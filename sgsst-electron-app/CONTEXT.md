# K+AIR — Contexto del Proyecto



> **Antes de arrancar a trabajar:** [`PROMPT.md`](../PROMPT.md) tiene las reglas de proceso


> y las trampas activas; [`Historial.md`](../Historial.md) tiene el estado de cierre de la


> última jornada. Este archivo describe el proyecto, no el estado puntual del trabajo.





**Última actualización:** 11 de diciembre de 2026
**Versión actual:** 0.1.254 (desarrollo) — último publicado v0.1.205
**Tipo:** Aplicación empresarial Electron para SG-SST (Colombia)
**Stack:** Electron 37 + vanilla JS + Python 3.11.9 (empaquetado) + SQLite (kair.db)

> **🆕 14-nov-2026 (mañana, décima parte) — EL ACTO DEL OWNER ABRIÓ LA COMPUERTA DE LA TABLA SUPLETORIA: ESTÁ ACTIVADA Y DESPACHADA**
> 
> **El acto.** La **S-25** se actuó: `config/tabla-conservacion.json` quedó con `aplicacion.activada: true`, `aplicacion.activado_at: "2026-11-13"` y `aplicacion.estado: ACTIVADA`, más el bloque `acto_de_apertura`. `version` (`1.0`) y `actualizado_at` (`2026-10-31`) **no se movieron**. Resultado: **15 993 B / `a7bdb281…56dd0`**.
> 
> **Desplegado, sin reiniciar.** Cinco archivos al servidor `kair-server` (`config/tabla-conservacion.json`, `src/services/retencion.js`, `scripts/generar-candidatos-v1.4.js`, `scripts/correspondencia-texto-codigo.js`, `legal-readiness.json`), con **respaldo previo** y **hashes verificados byte a byte en destino**. El acto, leído desde el archivo ya despachado: `activada = true`, `activado_at = 2026-11-13`, `estado = ACTIVADA`. El servicio sigue vivo (`active`, `/health` → `ok`, uptime 26,8 h): **no se reinició**.
> 
> **Lo que NO se desplegó.** `package.json`, `package-lock.json` y `src/schemas/*`: exigen `npm ci` con sudo y **Node 22** (M.14), y el servidor tiene zod 3.25.76. Copiarlos sin eso **tumbaría el próximo reinicio**.
> 
> **El texto.** El candidato del Anexo de Encargo se regeneró (100 787 B / `55a58967…46fc9`) con la **fase 4** del generador: las dos frases del §8 que afirmaban que la compuerta está cerrada ya no se dicen. El **texto suscrito no se corrige**: sigue en `6308b1f7…` (Encargo) y `fdd10551…` (Nube), y el manifiesto en `d9b59699…`.
> 
> **Medido.** Suite completa: **2 700 tests, 2 698 pass, 0 fail, 2 skipped** (180 archivos, `exit 0`). Barrido de 29 archivos: **0 caracteres prohibidos**, ASCII puro en los tres programas del motor y en los dos candidatos. Textos suscritos y manifiesto **intactos** tras la corrida.
> 
> **Las reglas nuevas.** `PROMPT.md` recibió la **§5.49** y las **trampas 172 y 173**: el EOL se mide con los bytes y un test del mecanismo no puede depender del archivo que se despacha.
> 
> **El commit y el push.** Esta ronda queda en el **📦1068** (`ba767bb5`, 26 archivos, +604 / −221) y en el **📦1069** (`5d1ad2a5`, 3 archivos), que anota el commit. Los dos quedaron **pusheados** a `origin/Dev` el 14-nov-2026: el remoto está en **`5d1ad2a5`**, verificado con `git ls-remote origin Dev`. Esta anotación viaja en el **📦1070**, que se pushea encima.
> 
> **El reinicio, medido.** El 14-nov-2026 el servicio `kair-firma` se reinició dos veces (10:04:13 y 10:29:45), con `SIGTERM` desde systemd y cierre limpio («Deactivated successfully»), no por caída: `NRestarts=0`. El proceso que quedó arriba (PID 582798, arrancado a las 10:29:45) carga el `retencion.js` y el `tabla-conservacion.json` de esta ronda: los dos archivos en disco son los del despliegue de las 09:46:39, con fecha anterior al arranque. `/health` responde `{"status":"ok","db":"ok","smtp":"configured"}` y el arranque no dio ningún error ni aviso (las migraciones, todas «y aplicada, saltando»). **Con esto la compuerta no está solo en el archivo: el proceso la está aplicando.** No lo ejecutó el agente: `sudo` en el servidor pideenha de contrasena y no hay TTY, y el proceso corre como `kairfirma`, así que no se puede señalar. Lo que no se pudo medir desde esta sesión: la base (`/opt/kair-firma/data/` es 755 `kairfirma`) y el `.env` (root 600).
> 
> **Lo que sigue.** La liberación por recálculo de la fila que quedó retenida (id 17), el **push** del 📦1072 (esta anotación), que espera el «pushea» del owner, la **ventana de Node 22** para el resto del código, la **firma de la v1.4** (dos párrafos los redactó el agente) y la decisión sobre `FIRMA_EXIGIR_ANEXO_NUBE`. Cifras: **25 solicitudes = 18 `EMITIDA` / 0 `RESPONDIDA` / 7 `CERRADA`**.
> 
> **🆕 14-nov-2026 (tarde, undécima parte) — LA FILA RETENIDA QUEDÓ LIBERADA CON SU PLAZO CALCULADO, Y EL INCIDENTE DEL FLAG QUEDÓ CORREGIDO Y CON RASTRO**
> 
> **El resultado.** La fila 17 (la única retenida por la compuerta cerrada) quedó con `fecha_conservacion = 2036-11-06T01:05:55.862Z` (3650 días, fuente `tabla_supletoria`, inicio `2026-11-06`) y su *hold* liberado (`gh_firma_holds` id 6, `activo = 0`). Las filas 14, 15, 16 y 18 (deber legal) siguen intactas. El servicio no se reinició (`MainPID` 582798, `NRestarts = 0`).
> 
> **El incidente, y la regla que salió de él.** El primer script dejó `conservacion_por_deber_legal` en **SI** en la ficha de ASEPLUS: el cuerpo del `PUT` salió de un `jq` que comparaba el **booleano** que devuelve la API contra `0`, y en `jq` `false != 0` es `true`. Con ese flag el planificador anula la fecha y el recálculo no liberaba nada (`sin_fecha: 1`). Se corrigió con un `PUT` que restaura el flag a **NO** (su valor original) y dispara el recálculo: `con_fecha: 1, liberados: 1`. El rastro conserva los **dos** movimientos (`NO → SI` y `SI → NO`), cada uno con actor y motivo.
> 
> **Las reglas nuevas.** `PROMPT.md` recibió la **§5.50** y las **trampas 174 y 175**: el cuerpo de un `PUT` de reemplazo sale del `GET` **sin convertir tipos**, y un `200 OK` no es la verificación (se compara contra la ficha leída y el efecto se comprueba en la fila y en el log).
> 
> **Lo medido para el bloque 2.** El Anexo de Nube vigente en el servidor es la **v1.3** (`fdd10551…b585d`, la misma huella del manifiesto y la que ASEPLUS suscribió y contrafirmó): encender `FIRMA_EXIGIR_ANEXO_NUBE` **no bloquea** a ASEPLUS. El preflight real da **exit 0** en los dos estados.
> 
> **El bloque 2, cerrado.** La compuerta `FIRMA_EXIGIR_ANEXO_NUBE` **ya estaba encendida** en el `.env` del servidor (`=true`); el servicio se reinició (PID 592109, `NRestarts = 0`, `/health` 200 local y por la URL pública) y la variable quedó verificada **en el proceso vivo**. Al correr el script, el shell avisó que la línea 81 del `.env` tiene un valor **con espacios sin comillas**: bash lo parte y trata de ejecutar la segunda palabra, systemd no (no hace parsing de shell) — por eso el servicio nunca lo notó. La **trampa 176** queda escrita.
>
> **La facultad de quien contrafirma.** Para la v1.4 basta con que el actor de la contrafirma sea el **representante legal de Gesstiar** (hoy *Javier Robles Fontalvo*): no tiene que acreditar nada más. Los 0 poderes vigentes solo afectan a quien contrafirme en nombre de otra persona.
>
> **El bloque 3, medido: la ventana está lista (y el runbook tenía un rollback peligroso, ya corregido).** El verificador de runtime ya está en el servidor (`/opt/kair-firma/app/deploy/verificar-runtime-node.sh`, idéntico al repo) y su **preflight de solo lectura da exit 0, 0 fallos**: Node 20.20.2 ABI 115, `better-sqlite3` 11.10.0 cargando y respondiendo `SELECT 1`, `/health` 200. Los dos insumos de la ventana se **descargaron y verificaron por SHA-256** (el runtime `v22.23.5 ABI 127` y el prebuild ABI 127, cuyo binario da `d7d9272b…da37`) y quedaron cacheados en `/tmp`. El runbook pedía `systemctl revert` para el rollback, y **la unidad de este servidor es local**: ese comando la habría **borrado**, dejando el servidor sin servicio. Corregido en el repo (el rollback ahora quita el drop-in a mano) y escrito como **trampa 177**.
>
> **Lo que sigue.** Abrir la ventana de Node 22 (script en el servidor, con rollback automático), el resto de la ronda 23 (bloque 4) y **firmar la v1.4** (`55a58967…46fc9`) en el bloque 5.
> **🆕 16-nov-2026 (tarde, decimoseptima parte) — EL MENSAJE DEL COMMIT DE PUBLICACIÓN DE `gh-pages` SALIÓ CON BOM, Y UN COMMIT YA PUBLICADO SE CORRIGE CON `--amend` + `--force-with-lease`**
>
> **El defecto.** El commit de publicación (`cb4fadc`) salió con el **BOM (U+FEFF) al inicio del mensaje**: el archivo del mensaje se escribió con `Set-Content -Encoding UTF8`, y en PowerShell 5.1 eso **escribe BOM**. El árbol publicado estaba **correcto** —las siete rutas servían byte a byte igual al repo—, así que el defecto **no se veía en el sitio**: estaba en el texto, y `git log --oneline` se lo come.
>
> **Lo que se comprobó antes de pisar.** Que el commit era **propio** (padre `f99a686f`, autor `K+AIR Dev`, nadie más publica la rama), que el **árbol no cambiaba** (`e7e7c2ccc50fc5e34eed95f121316a7390df39b9` antes y después) y que el remoto estaba en `cb4fadc631c5453fa55049c754ee5b16925d2b35`.
>
> **Lo que se hizo.** Mensaje reescrito y **medido antes de commitear** (217 B, sin BOM, sin CR, 0 no-ASCII) → `git commit --amend -F` → `a7a4097c`, árbol idéntico. Push con `--force-with-lease=gh-pages:cb4fadc…` — **nunca `--force` a secas** (§5.31). Remoto: `origin/gh-pages = a7a4097ccdec983b2a5970e4931c93f87c32c52c`.
>
> **La verificación.** Las siete rutas públicas respondieron **200** y son **byte a byte idénticas** al repo: `index.html` (4 651 B, `c7347599f316`), `anexo-nube-v1.4.html` (111 462 B, `57983e54ffd2`), `anexo-encargo.html` (100 787 B, `a3014202ed81`), `politica-firma.html` (15 729 B, `671c432bbb17`), `privacidad.html` (28 100 B, `87c2f8db82e4`), `terminos.html` (21 317 B, `7f59d3dc8412`), `autorizacion-trabajadores.html` (12 734 B, `e4fb6e44ca2a`).
>
> **Las reglas nuevas.** `PROMPT.md` §5.56 + trampa 186: el mensaje de un commit es un archivo, y `Set-Content -Encoding UTF8` le pone BOM; un commit ya publicado se corrige con `--amend` + `--force-with-lease`, verificando que lo que se pisa es propio y que el árbol no cambia. Entrada en `BITACORA.md`.
>
> **Pendiente del owner.** Comunicar el cambio sustancial a las empresas clientes por el canal de atención (lo exige el §9 de la Política de la firma) y limpiar `/tmp` del servidor (778 MB, con `sudo`).
> **🆕 16-nov-2026 (noche, decimonovena parte) — LA APP INSTALADA ERA LA RELEASE DEL 28-OCT, Y EL CACHE-BUST DE LA VISTA DE ANEXOS IBA A DOS VELOCES**
>
> **El hallazgo.** La app instalada (`C:\Program Files\K+AIR`) es la release **`v0.1.252` del 28-oct-2026**: **98 commits** atrás del repo. El trabajo de anexos en la app es del 7-nov en adelante (📦1037, 📦1038, 📦1039/1041/1047, 📦1082). Escaneando el `app.asar` instalado: **0 apariciones** del panel del operador, de `firma:anexo:contrafirmar` y de `firma:empresa:anexos`. `npm run dev` corre el working tree, que sí los tiene. Para ver los botones en la app instalada hay que **reconstruir el instalador**, y hay que **subir la versión** antes (`artifactName` lleva el número: si no, el instalador nuevo se llama igual al viejo y el auto-updater no lo ve).
>
> **El defecto encontrado al medir (📦1083).** El 📦1082 bumpeó el `?v=` del script del panel y dejó el de la hoja y el del iframe con los tokens viejos: el panel del operador **no aparecía** con cache, y la causa estaba en un archivo que nadie había tocado. Los tres tokens van ahora al compás: `GH-20261116-contrafirma-nube` (hoja y script) y `20261116-contrafirma-nube` (el iframe).
>
> **Medido.** Guard nuevo `main/test-cache-bust-anexos-1083.js` **6/6** con **3 mutaciones que mueren**. Suite de la app **154/154 en verde**. `renderer.js` parcheado por bytes (CRLF puro) y `config-viewer.html` en LF.
>
> **Riesgo abierto.** El 📦1042 (panel embebido en Configuración) **nunca se ha probado en un `.exe`**: `components/config/**` va en `asarUnpack` y el panel vive en el asar, con ruta relativa. Hay que medirlo en el build.
>
> **Reglas nuevas.** `PROMPT.md` trampa 188.
> **🆕 16-nov-2026 (tarde, decimoctava parte) — EL SEGUNDO ACTO DEL ANEXO DE NUBE YA SE HACE DESDE LA APP: HANDLER, PRELOAD, BOTONES Y PRUEBAS**
>
> **El hueco.** El **segundo acto** del Anexo de Nube (la contrafirma de K+AIR) tenía sus dos rutas en el servicio desde el 9-nov-2026, pero en la app **no había camino**: ni handler en `main/firma-bridge.js`, ni método en `preload.js`, ni botón en el panel del operador. El operador lo hacía **por HTTP a mano**. Un carril paralelo no se mide, y el que faltaba era justo el segundo acto: el que hace que el instrumento quede **EJECUTADO**.
>
> **Lo que se hizo (📦1082).** `firma-client.js` (`adminPedirCodigoContrafirmaNube`, `adminContrafirmarNube`), `firma-bridge.js` (`firma:anexo:nube-contrafirma-codigo`, `firma:anexo:nube-contrafirmar`), `preload.js` (`firmaAnexoNubeContrafirmaCodigo`, `firmaAnexoNubeContrafirmar`) y el panel del operador (los dos botones + el `_modo` que decide el instrumento).
>
> **La invariante.** El modal tiene que saber de qué instrumento es: sin eso contrafirma el equivocado, y el service lo acepta. Los guards son de comportamiento. Y el Nube **no** tiene el paso `verificar-representante` (lo coteja el service): un guard **prohíbe** ese botón.
>
> **El check invertido.** El del 📦1038 prohibía el botón del Nube porque no había canal; se invirtió (§7.3) después de escribir los handlers.
>
> **Medido.** Suite de la app **153/153 en verde**; test nuevo **14/14**; anexos que ya existían **27/27**; cliente y bridge **141/141**. `?v=` del panel bumpeado a `GH-20261116-contrafirma-nube`.
>
> **Reglas nuevas.** `PROMPT.md` §5.57 + trampa 187.
>
> **Pendiente del owner.** Comunicar el cambio sustancial a las empresas clientes (§9 de la Política de la firma), limpiar `/tmp` del servidor (778 MB, con `sudo`) y probar el botón en la app instalada: **esto no toca el servicio**, así que no hay nada que redesplegar.
> **🆕 16-nov-2026 (tarde, decimosexta parte) — EL SITIO PÚBLICO AFIRMABA UN MUNDO VIEJO EN CUATRO DOCUMENTOS Y ADEMÁS LO SERVÍA DESDE OTRA RAMA: SE CORRIGIERON LOS CINCO Y SE PUBLICÓ `gh-pages`**
>
> **Lo que pedía el owner.** `sitio/index.html` → Anexo de Nube v1.4 y la cuenta de correo vigente. La cuenta vigente, medida en el manifiesto (`canales.transaccional`) y en el Anexo de Nube v1.4: **`kair@gesstiar.com`**, cuenta **empresarial de Google Workspace** con el CDPA aceptado el 10-nov-2026 (P2, P4 y P5 cerrados ese día: verificación en dos pasos, SPF/DKIM/DMARC publicados, envío real con `dkim=pass; spf=pass; dmarc=pass`).
>
> **Lo que apareció al medir.** El `index.html` apuntaba al **v1.1** y decía «cuenta gratuita de Gmail»; la **Política de la firma** (idéntica byte a byte en `legal/`) decía «**No se utiliza Google Workspace**», «Google no actúa como encargado» y «transferencia internacional del artículo 26… pendiente de revisión jurídica»; **`privacidad.html`, `terminos.html` y `autorizacion-trabajadores.html`** repetían lo mismo. Y el sitio (kair.fyi) **sale de la rama `gh-pages`**, que publicaba el Nube **v1.3** y el Encargo **2026-11-11**: el mundo iba tres documentos atrás del repo.
>
> **Lo que se corrigió (acto expreso del owner, sobre los hechos verificados).** Cinco documentos: `index.html` (canal + enlaces al v1.4 + fecha), `politica-firma.html` (§4 canal; §6 Google como **subencargado**; §6 transmisión internacional a un Encargado, **no** el art. 26; título; enlace; fechas), `privacidad.html` (fila de terceros, «Quién interviene», «Qué puede afirmar el responsable», aviso de la condición pendiente), `terminos.html` (ítem del proveedor de correo y el de servicios de terceros) y `autorizacion-trabajadores.html` (de dónde salen los mensajes). Las cuatro copias de `legal/` quedaron **byte a byte idénticas** a las de `sitio/`, y el barrido de afirmaciones vencidas da **0**. Los anexos **ya suscritos** (v1.0–v1.3, 2026-11-06 y 2026-11-11) **no se tocaron**: son instrumentos de su época. Test de readiness que ata el canal de PQRS a los documentos publicados: **63/63**.
>
> **La publicación.** `gh-pages` regenerado desde `sitio/`, **conservando el `CNAME`** (`kair.fyi`), con su commit y su push, y verificación por HTTP.
>
> **Pendiente del owner.** Comunicar el cambio sustancial a las empresas clientes por el canal de atención (lo exige el §9 de la propia Política de la firma) y limpiar `/tmp` del servidor (778 MB, con `sudo`).
>
> **Regla nueva.** `PROMPT.md` §5.55 + trampa 185: el sitio público se publica desde otra rama, y publicar es un acto aparte con su `CNAME` y su verificación por HTTP.
> **🆕 16-nov-2026 (tarde, quinceava parte) — EL 📦1078 ESTÁ PUSHEADO Y DESPLEGADO, Y LOS DOS GATES DEL SERVICIO VIVO SALEN LISTOS: 42 ÍTEMS, 41 OK, 0 PENDIENTES, 0 BLOQUEANTES**
>
> **El commit y el push.** `23b32835` (9 archivos, +356 / −30), con el remoto medido en `git ls-remote origin refs/heads/Dev`: local y remoto en sync.
>
> **El paquete, armado desde el commit** con `git archive` y la misma selección del anterior (255 de app + 6 legales), **0 diferencias de bytes** contra los blobs, sello generado **sobre el stage** → `arbol 5d651446b9f5` (255 archivos, commit `23b32835`), tar de 1 387 957 B con sha256 `7a0f4af1…`, verificado en el servidor. Frente al paquete del 📦1077: **3 archivos cambiados, ninguno nuevo**.
>
> **El despliegue (lo ejecutó el owner con `sudo`).** Respaldo `backup-v14-1078-20261116-184248.tar.gz` (1,5 M), servicio **activo (PID 687140)**, `NRestarts = 0`, arranque 18:42:52 (-05).
>
> **Verificado desde AFUERA (no del log del script):**
>
> - Sello **recalculado** en el servidor: `OK: el arbol corresponde al sello (5d651446b9f5, 255 archivos)`, exit 0.
> - `/health` por la URL pública: **200**, con `commit 23b32835` y `arbol 5d651446b9f5`.
> - Los dos textos servidos **byte a byte**: Anexo de Encargo (100 787 B, `a3014202…`) y Anexo de Nube v1.4 (111 462 B, `57983e54…`).
> - **Gate vivo** con el manifiesto **desplegado** y una copia consistente de la base (`sqlite3 .backup`, borrada al terminar): `publicacion` **LISTO** y `primera_firma` **LISTO** — 42 ítems, 41 OK, 0 pendientes, 0 avisos, 1 N/A, **0 bloqueantes**.
> - El manifiesto desplegado declara `anexo_nube.firmado = true` + `contrafirmado = true` (v1.4) y `anexo_encargo.estado = "firmado"` (2026-11-12), y su nota dice **"SUSCRITO: …"**: **0 ocurrencias** de "NO SUSCRITO todavia".
>
> **La lección del turno.** Mi primer script de verificación usó `sudo -u kairfirma` y falló («sudo: a terminal is required»): por SSH no hay TTY. La verificación del agente es **de solo lectura y sin `sudo`**; lo que necesita root lo ejecuta el owner (trampa 117).
>
> **Pendiente.** `sitio/index.html` (sigue apuntando al Anexo de Nube v1.1 y menciona la cuenta de Gmail anterior — acto aparte del owner), la limpieza de `/tmp` (778 MB, con `sudo`) y la cola de la ronda 25.
> **🆕 14-nov-2026 (noche, catorceava parte) — LA v1.4 QUEDÓ SUSCRITA Y CONTRAFIRMADA (LOS DOS ACTOS), EL MANIFIESTO SE REGENERÓ DESDE LA BASE, EL SERVICIO VIVO YA SIRVE LA v1.4, Y LOS "5 BLOQUEANTES" DEL GATE ERAN UNA MEDICIÓN CONTRA UNA COPIA SIN EL WAL: NO QUEDA NINGÚN BLOQUEANTE REAL**
>
> **El despliegue canónico (y el error propio que quedó escrito).** El paquete sale del **commit** con `git archive`: un stage de **255 archivos** de la app más 6 legales, con **0 diferencias de bytes** contra el repo, y el sello generado **sobre el stage** → `arbol 2a48678f4656` (255 archivos). El tar final (`/tmp/kair-v14-can.tar.gz`, 1 386 304 B, sha256 `56856f91…`) se verificó en el servidor y su reextracción de prueba dio el sello en verde. Los **dos primeros intentos** (14:41 y 14:53) mapearon la app a `app/firma-service/` y dejaron el despliegue **a medias**: el `legal/` sí quedó bien, la app viva siguió siendo la de `72fab5d3` → **trampa 181**. El espurio (7 archivos) se borró **solo después** de comprobar que coincidían byte a byte con `app/`. El owner ejecutó `/tmp/desplegar-v14.sh`: respaldo `backup-v14-20261114-150806.tar.gz` (1,4 M), servicio **activo (PID 621720)**, `NRestarts = 0`, `/health` 200. **Verificado desde afuera**: sello recalculado `OK: 2a48678f4656, 255 archivos`; `/health` local y `https://firma.kair.fyi/health` 200 con `commit ec9a891b`; espurio inexistente; `anexoNubeModelo.js` `2af393c2…` con `VERSION_MODELO = '1.4'`; los dos textos servidos con sus huellas (`a3014202…` y `57983e54…`). El manifiesto vivo seguía siendo el viejo (`9afa23a3…`): por eso el redespliegue del 📦1078 es necesario.
>
> **Los dos actos ocurrieron, y tienen actas.** Antes hubo que **retirar los punteros viejos** de la ficha (cuatro actos administrativos con `X-Admin-Motivo`): lo que se retiró es el **puntero, no el hecho** (las suscripciones anteriores quedan `FIRMADA`, con evidencia y acta). Luego ASEPLUS suscribió el **Anexo de Encargo 2026-11-12** (22:04:48.888Z) y el **Anexo de Nube v1.4** (22:06:42.921Z), y K+AIR **contrafirmó** los dos (22:19:21.359Z y 22:19:21.649Z), con la representación verificada contra el RUT (22:10:26.784Z) y la facultad acreditada como `REPRESENTANTE_LEGAL_ENCARGADO`. Actas: `acta-3-anexo-encargo.pdf` (`d75d0c7b…`), `acta-3-contrafirma-anexo-encargo.pdf` (`c319ce0c…`), `acta-3-contrafirma-anexo-nube.pdf` (`144a7bef…`).
>
> **El manifiesto se regeneró desde la base viva**, con los scripts que la leen: `anexo_encargo.estado = "firmado"`, `anexo_nube.firmado = true` + `contrafirmado = true`, historial sin duplicados (`2026-11-06`, `2026-11-11`, `1.1`, `1.3`). El manifiesto nuevo del repo mide **48 080 B**, sha256 **`115a94e7…58d72`**, ASCII puro, LF, sin BOM.
>
> **Tres defectos corregidos, los tres con test.** (1) **La acción del item `publicado` estaba invertida** (`readinessLegal.js:1334`): `_accionSi(condicion, accion)` devuelve la acción cuando la condición es **falsa**, y la llamada pasaba **tres** argumentos (el tercero se descartaba en silencio). (2) **La `nota` del manifiesto congelaba el estado** ("NO SUSCRITO todavia" con el texto fijo en el código, contradiciendo `"estado": "firmado"`): ahora se arma con el estado real. (3) **El test del 1047 congelaba el estado del mundo**: ahora verifica la **coherencia** (versión, huella del archivo real, fecha, evidencia).
>
> **El gate: la contradicción quedó resuelta con un experimento, no con una interpretación.** Medido contra la **misma** base (copia consistente con `sqlite3 .backup`), con la variable del servicio vivo (`FIRMA_EXIGIR_ANEXO_NUBE=true`):
>
> | manifiesto | gate | listo | items | OK | pendientes | bloqueantes pendientes |
> |---|---|---|---|---|---|---|
> | el viejo (el desplegado) | `publicacion` | sí | 42 | 37 | 3 | 0 |
> | el viejo (el desplegado) | `primera_firma` | **no** | 42 | 37 | 3 | **4** (`firmado_nube`, `contrafirma_nube`, `estado_encargo`, `empresas_base`) |
> | el nuevo (con la firma) | `publicacion` | sí | 42 | 41 | 0 | 0 |
> | el nuevo (con la firma) | `primera_firma` | **sí** | 42 | 41 | 0 | **0** |
>
> **La medición anterior (5 bloqueantes, uno de ellos "la versión activa es v1.5, pero el manifiesto declara v1.6") corrió contra una copia hecha con `cp` del archivo principal**: con WAL, ese archivo tiene el estado del **último checkpoint** (11-nov 12:13), donde la v1.5 seguía vigente. **La prueba:** con esa copia sin WAL el gate reproduce **exactamente** los números de la medición anterior (`42 items · OK 35 · Pendientes 4 · Avisos 2 · 5 bloqueantes`); con la copia consistente, el mundo real.
>
> **Consecuencia: el bloqueante que quedaba NO EXISTÍA.** La v1.6 **ya estaba vigente** desde el 11-nov (`gh_firma_acuerdo_versiones` `id 5`, `activa = 1`, desde `2026-11-11T19:51:42.036Z`) **y con su aprobación operativa** (`gh_firma_aprobaciones_publicacion` `id 4`, `OPERATIVA`, 2026-11-11, la huella `08e1eb8b…` que declara el manifiesto). La **§5.37** ya lo decía: la regla existía y la medición la violó. La línea "Pendiente … los 2 bloqueantes del gate del Acuerdo" de la treceava parte queda **desmentida por esta**: era una medición, no un hecho.
>
> **Las reglas nuevas.** `PROMPT.md` recibió la **§5.54** y la **trampa 184**; y la **trampa 183 se corrigió antes de commitearla** (decía "en producción" algo que solo ocurrió en la copia sin WAL: el defecto era **latente**, el item estaba en verde). Regla: un bloqueante medido contra una copia **no se ejecuta: primero se reproduce**; y toda afirmación "en producción pasa X" dice **contra qué base y con qué copia** se midió.
>
> **Medido.** Suite oficial **2 709 tests · 2 707 pass · 0 fail · 2 skipped** (Node 22, en solitario). Manifiesto `115a94e7…58d72`. Sello `2a48678f4656` (255 archivos). `/health` 200 con `commit ec9a891b`.
>
> **Pendiente.** Commit y push (esperando «dale» y «pushea») y el redespliegue con `sudo` (lo ejecuta el owner): hasta que salga el 📦1078, el servicio vivo sirve la v1.4 con el **manifiesto viejo** y el gate vivo sigue mostrando los 4 bloqueantes de la primera firma. Después: `sitio/index.html` (sigue apuntando al Anexo de Nube v1.1 y menciona la cuenta de Gmail anterior — acto aparte) y la limpieza de `/tmp` (775 MB).
> **🆕 14-nov-2026 (noche, treceava parte) — PUBLICADOS LOS DOS TEXTOS DE LA v1.4 (ENCARGO 2026-11-12 Y NUBE v1.4). EL INVARIANTE DEL GENERADOR ESTABA ROTO Y SE CORRIGIÓ ANTES DE PUBLICAR: EL TEXTO PUBLICADO ES, BYTE A BYTE, EL QUE EL GENERADOR PRODUCE.**
>
> **Lo que quedó vigente.** Anexo de Encargo **2026-11-12** (`a3014202…6aa50`, 100 787 B) y Anexo de Nube **v1.4** (`57983e54…392a4`, 111 462 B), en `legal/` y en `sitio/`, byte a byte iguales. Los dos textos ya suscritos **intactos**: la v1.3 del Nube (`fdd10551…b585d`) y el Encargo 2026-11-11 (`6308b1f7…b8948`), que además se conservó aparte en `legal/anexo-encargo-2026-11-11.html` y `sitio/anexo-encargo-2026-11-11.html` (al reemplazar el vigente, el suscrito se iba a perder del repo).
>
> **Publicar un texto nuevo mueve cuatro cosas a la vez** —la fuente, el generador, el texto y el manifiesto— y el repo describía el mundo anterior en tres. Tres hallazgos, los tres corregidos **en el motor**, no a mano en el texto: (1) el §8 del Encargo traía el texto de la compuerta **cerrada** escrito a mano, y ahora se **deriva de la fuente** (`config/tabla-conservacion.json`: `aplicacion.activada` + `aplicacion.activado_at`); (2) el candidato del Encargo decía 11-nov-2026 en el pie y 12-nov-2026 en el encabezado: el texto publicado es el candidato con **esa una línea** normalizada por el generador, y un guard mide la diferencia **entera**; (3) el Nube v1.4 decía «Versión 1.3» en el subtítulo y en la línea de fecha de la página, con el pie ya en 1.4: tres anclas más en `determinaciones-v1.4.js` (`EXT-15`, `EXT-17`, `EXT-35`).
>
> **El manifiesto, con otro defecto corregido.** El bloque del Anexo de Nube empujaba la suscripción anterior a `versiones_firmadas`; el del Anexo de Encargo **no**, y al publicar la 2026-11-12 la suscripción del **2026-11-11** (suscrita y contrafirmada el 12-nov-2026) **desaparecía del manifiesto**. Corregido: a la historia pasa una firma que **no** describe el texto vigente, y se comprueba por **versión y por huella**.
>
> **El estado que esto deja (y hay que saberlo).** Los dos textos vigentes están **NO firmados** (`firmado: false`, `estado: "no_firmado"`), porque faltan los dos actos: la suscripción de la Empresa y la contrafirma del Encargado. El gate, por tanto, **baja** en `firmado_nube` y `estado_encargo`, y **ASEPLUS queda deshabilitada** para firmar documentos de sus trabajadores hasta que se re-suscriba al v1.4: es la consecuencia de sustituir un texto, y lo declara el §12 del propio v1.4.
>
> **Medido.** `--check` del generador en verde; `legal/` = `sitio/` para los dos textos; suite oficial **2 708 tests · 0 fail** · 2 skipped · `exit 0` (Node 22, corrida en solitario); manifiesto con cabecera `2026-11-14` e historial `2026-11-06`, `2026-11-11`, `1.1`, `1.3`; registro nuevo en `PROMPT.md` (§5.52 y trampas 179 y 180).
>
> **Pendiente.** Commit y push (esperando «dale» y «pushea»), despliegue con `sudo` (lo ejecuta el owner), suscripción de ASEPLUS al v1.4 y contrafirma de K+AIR, y los 2 bloqueantes del gate del Acuerdo (la v1.6 en la base y la aprobación operativa). El índice del sitio (`sitio/index.html`) **sigue apuntando al Anexo de Nube v1.1** y describe el canal de correo con la cuenta de Gmail anterior: queda para el owner, porque tocar el sitio público es un acto aparte.
> **🆕 14-nov-2026 (noche, duodécima parte) — LA VENTANA DE NODE 22 SE ABRIÓ Y FUNCIONÓ, PERO EL VERIFICADOR LA ABORTÓ: ERA UN FALSO NEGATIVO DEL PROPIO VERIFICADOR**
> 
> **Lo que pasó.** La ventana se ejecutó y **funcionó** (Node v22.23.5 ABI 127 en el servicio, módulo ABI 127, `/health` 200, `checks.db == "ok"`, `NRestarts = 0`), pero el verificador devolvió **1** y el script hizo **rollback** de una ventana sana. El rollback dejó el servidor como estaba: Node v20.20.2, módulo ABI 115, sin drop-in, crons reactivados, `/health` ok.
> 
> **La causa raíz y la corrección.** El paso 4 del verificador solo se ejecuta cuando el node del PATH **es distinto** del del servicio —justo el estado de la ventana—, y ahí la consola no puede cargar el módulo ABI 127: el script lo contaba como **fallo** y abortaba una ventana correcta. Ahora el desajuste de la consola es un **aviso** (con los ABIs y a qué node usar) y solo es fallo si **los dos** nodos fallan; el paso 3 (el node **del servicio**) sigue siendo fallo. El verificador corregido está **desplegado en el servidor** (`1dccf71d…a59`, idéntico al repo) y el preflight vuelve a dar exit 0.
> 
> **La prueba.** `tests/scripts/verificar-runtime-node.test.js` (**5/5**, y el corredor oficial lo descubre: la suite pasó de 2 700 a **2 705 tests**) **ejecuta en `bash`** el bloque del paso 4 con los dos códigos simulados (aviso/0 fallos y fallo), no solo mira el texto del script.
> 
> **La regla nueva (trampa 178).** Un verificador que cuenta como fallo el estado que su propio mecanismo produce **aborta una ventana que funcionó**: la comprobación tiene que distinguir «el servicio no carga el módulo» de «la consola no carga el módulo».
> 
> **Lo que sigue.** Re-ejecutar la ventana (`sudo bash /tmp/kair-ventana-node-22.sh`, con el verificador ya corregido y los insumos cacheados en `/tmp`), el **push** de 📦1073–📦1076, el bloque 4 (resto de la ronda 23) y **firmar la v1.4** (`55a58967…46fc9`).
> **La ventana, ABIERTA y verificada (14-nov-2026, 12:24).** El owner corrió `sudo bash /tmp/kair-ventana-node-22.sh` y pasó: preflight exit 0 → Node **v22.23.5 ABI 127** en `/opt/kair-firma/node22` (sin tocar `/usr/bin/node`) → módulo ABI 127 (`d7d9272b…da37`) → *drop-in* → reinicio → **PID 598878**, `NRestarts = 0` → verificador **exit 0 en sus dos variantes** (sin expectativas y con `22/ABI 127`), **0 fallos y 3 avisos** (los avisos son los correctos: la consola no puede cargar el binario ABI 127, y el aviso dice a qué node apelar) → `/health` 200 con `db=ok` → **4 crons reactivados**. **Verificado desde fuera**, sin depender del pegado: `ExecStart` apunta al runtime de Node 22, el módulo vivo es `d7d9272b…da37`, `/health` 200 local y público, **0 errores** en el journal del arranque, y `/usr/bin/node` sigue en v20.20.2 con el rollback disponible.
>
> **Lo que abre el bloque 4 y su trampa.** Ya se puede correr `npm ci`, pero **tiene que correr con `/opt/kair-firma/node22/bin/npm`** (npm 10.9.9): con `/usr/bin/npm` (Node 20, ABI 115) instala un módulo ABI 115 y el servicio —que ahora corre con Node 22, ABI 127— **deja de poder abrir la base al próximo reinicio**. Precondiciones medidas: registry de npm **200**, **90 GB** libres.
>
> **El diff real repo ↔ servidor, por SHA-256 (237 archivos).** **219 iguales, 18 diferentes, 22 solo en el repo.** Los 18: `package.json` (repo: **zod ^4.6.7**, `express ^4.22.3`, `nodemailer ^10.5.0`; servidor: zod 3.25.76, express 4.22.2, nodemailer 6.10.1), `package-lock.json` (lockfileVersion 3), `src/config.js`, los **4 `src/schemas/*`** (zod 4), `src/routes/anexoEncargo.js`, `anexoNube.js`, `health.js`, `src/services/publicFlow.js`, `readinessLegal.js`, tres `scripts/` y tres `deploy/`. Los 22 que solo están en el repo son scripts de trabajo y fixtures que **no** van al servidor. **Copiar sin el `npm ci` es el fallo ya pagado una vez**: el servidor quedaría declarando zod 4 con zod 3, y eso se ve en el **próximo reinicio**.
> **El bloque 4, preparado y ENSAYADO (la ventana ya no lo bloquea).** `npm ci` tiene que correr con **`/opt/kair-firma/node22/bin/npm`** (npm 10.9.9): con el npm de Node 20 instala un módulo ABI 115 y el servicio —que ya corre con Node 22, ABI 127— **deja de poder abrir la base al próximo reinicio**. Banco: `npm ci --omit=dev` exit 0, **0 vulnerabilidades**, módulo `d7d9272b…da37` (ABI 127), **zod 4.6.7**, **express 4.22.3**, **nodemailer 10.5.0**, **proxy-addr 2.0.8** (la crítica, cerrada), **qs 6.16.2**. Ensayo realista (copia del app real + el tar encima, env falso): `npm ci` exit 0, los **11 módulos nuevos cargan**, y **`src/server.js` arranca**: `/health` → **200**. El app real quedó intacto.
>
> **Un `require` que faltaba (encontrado antes de desplegar).** El `health.js` nuevo usa `scripts/generar-sello-version.js` (el **sello de versión**), que **no estaba en el servidor**: el `/health` habría seguido anunciando la versión fija. Se agregó al tar. El servidor **no es repo git**, así que el sello se genera con `--commit=<sha>`: en el ensayo dio `commit fb83afa4`, `arbol e92e5e94a70a` (239 archivos), y el `/health` lo lee.
>
> **Las migraciones ya están aplicadas** (las **61**, hasta la `062`): el despliegue no migra nada. El `.env` (root 600) lo lee systemd y **no se toca**.
>
> **Un cambio de comportamiento (L7, decidido por el abogado).** El repo deja **inerte** `FIRMA_EXIGIR_MEDIO_PERSONAL_OTP` y hace el rechazo del OTP hacia un buzón corporativo **incondicional**: hoy en el servidor está **apagado**. Viene del Acuerdo v1.2 (27-oct-2026) y del dictamen L7 (12-nov-2026), y el texto vigente ya lo declara incondicional. No es un defecto del despliegue: es una corrección que llega tarde.
> **El bloque 4, DESPLEGADO y verificado (14-nov-2026, 12:52).** `npm ci --omit=dev` con el npm de Node 22 → `added 119 packages`, **0 vulnerabilidades**; módulo **ABI 127** (`d7d9272b…da37`); sello de versión generado (`commit fb83afa4`, `arbol e92e5e94a70a`, 239 archivos) y leído por el `/health` (`version_sello.estado: presente`); servicio **PID 606380**, `NRestarts = 0`; verificador **exit 0** con 22/127 y **0 avisos**; **0 errores** en el arranque; migraciones **61**, «No hay migraciones pendientes». Respaldo del código viejo en `/opt/kair-firma/app.bak-bloque4-20261114-125119/app`.
>
> **Las versiones que quedaron (el punto de todo esto).** **zod 4.6.7**, **express 4.22.3**, **nodemailer 10.5.0**, better-sqlite3 11.10.0, **proxy-addr 2.0.8**, **qs 6.16.2**. `npm audit`: **0 vulnerabilidades**. Con esto quedan cerradas las tres alertas de producción que estaban vivas: **`proxy-addr 2.0.7` (la crítica)**, `express 4.22.2` y `nodemailer 6.10.1`.
>
> **Verificado desde fuera.** `ExecStart` → `/opt/kair-firma/node22/bin/node`; `/health` **200** local y público con `db: ok`, `smtp: configured` y el `version_sello`; **0** errores en el journal; el **cron de salud** dio **OK local y OK público** a las 12:55 y a las 13:00; las **61 migraciones** siguen aplicadas.
>
> **Un error mío en el script (no del despliegue).** El paso 6d probaba dos rutas **inventadas** (`/api/public/acuerdo`, `/api/public/anexo-nube/vigente`) y por eso dieron 404. Las reales: `/internal/acuerdo-activo` → **401** y `/internal/admin/empresas` → **401** (existen y piden credenciales). **El check que sirve es una ruta real que da 401, no 404.**
>
> **Lo que este despliegue activó.** El código nuevo deja **inerte** `FIRMA_EXIGIR_MEDIO_PERSONAL_OTP` y hace el **rechazo del OTP hacia un buzón corporativo (400 `MEDIO_OTP_CORPORATIVO`) incondicional**; antes estaba **apagado**. La variable **no está** en el `.env` y **no hace falta**: el código ya no la lee (dictamen L7 del 12-nov-2026 sobre el Acuerdo v1.2 del 27-oct-2026). El despliegue no rompió nada, pero **cambia el comportamiento de la firma**: una solicitud cuyo OTP vaya a un buzón que la Empresa pueda leer **se rechaza**.
> **Una inconsistencia del sello (y su arreglo).** El `VERSION` del servidor dice `commit fb83afa4`, pero el árbol desplegado incluye el verificador **corregido**, que estaba **sin commitear** (el 📦1076). El `arbol e92e5e94a70a` **sí** describe el contenido real (se calcula por contenido, no por git); lo que no cuadra es el **número de commit**. **El arreglo es regenerear el sello** (`--commit=<sha del 📦1076>` + reinicio), **no editar el `VERSION` a mano**: es un archivo generado.
>
> **El estado real de la base, con los nombres de tabla reales.** **1** empresa, **2** solicitudes de titular (**las 2** `RESPONDIDA`), **5** firmas, **2** suscripciones al Anexo de Nube, **2** al Anexo de Encargo, **5** holds, **61** migraciones. **En producción no hay ninguna solicitud `EMITIDA`**: los 18/19 actos `EMITIDA` de las colas anteriores son de la **tabla de conservación del repo**, no de la base.
>
> **La deuda que queda, medida.** **239 archivos en 777** en el `app/` vivo (**153** en `src/`, **64** en `scripts/`, **61** en `src/db/schema/`), más los respaldos que los duplican. **`/tmp` ocupa 775 MB** (637 MB de bancos de ensayo de rondas anteriores + **56 MB** del banco de hoy, que quedó con dueno `root` y **necesita `sudo` para borrarse**). **`/usr/bin/node` sigue en v20.20.2** (runtime del sistema, a propósito; el servicio usa el suyo), pero la VM en sí sigue en Node 20, que es EOL. **Solo hay 1 empresa** y es **ASEPLUS, de prueba**. El **manifiesto vivo ya coincide byte a byte con el repo** (`d9b59699…`): las dos notas contradictorias están resueltas. Los **textos suscritos intactos**: `anexo-encargo.html` `6308b1f7…`, `anexo-nube-v1.3.html` `fdd10551…`.
> **🆕 13-nov-2026 (tarde, novena parte) — CAMBIÓ LA REGLA DE LA COMPUERTA DE LA TABLA SUPLETORIA: EL ESCRITO FORMAL DEL ABOGADO DEJA DE SER REQUISITO, LA S-02 SE CERRÓ POR RESOLUCIÓN Y LA TABLA PASÓ A 25 SOLICITUDES (19 `EMITIDA`, 0 `RESPONDIDA`, 6 `CERRADA`).**
> 
> **Qué decidió el owner.** La compuerta de la tabla supletoria de conservación **no exige** la validación escrita de un tercero: la abre un **acto expreso y fechado** del owner (`aplicacion.activada` en `true` más `activado_at` con fecha). Y el Anexo de Encargo **v1.4** (aún sin firmar) tiene que decir esa regla, porque se va a firmar.
> 
> **Lo que se encontró antes de tocar nada (y era falso).** El **Acuerdo vigente es la v1.6** (publicada y activa desde el 11-nov-2026), y su **numeral 8.6(a) sí describe la tabla supletoria**: la administra K+AIR, es configurable, cada regla ha de tener fundamento y punto de inicio, se publica en el Anexo de Encargo y un cambio en ella no altera los plazos ya calculados. La tabla cumple los cuatro requisitos en sus ocho categorías, y el numeral **no exige** ninguna validación escrita de un tercero: lo que la exigía era **el código de K+AIR** (decisión del 12-nov-2026). La `nota` del config y el comentario del código afirmaban lo contrario: era falso y quedó corregido.
> 
> **Lo que cambió.** `retencion.js`: `_tablaActivada()` exige `activada: true` **y** `activado_at` con fecha, y ya no mira `validado_por` ni `validado_at` (el código nunca exigía un abogado por nombre). `config/tabla-conservacion.json`: `PREPARADA`, con `activada: false` y `activado_at: null` (**la compuerta sigue cerrada**) y con `consulta_juridica` como registro del escrito archivado. El generador de los candidatos recibió una **fase 3** que corrige las dos frases del §8 del Anexo de Encargo que decían lo contrario: el candidato pasó de 100 153 B / `d4df187a…4e2967` a **100 396 B / `b345ab87…3a749`**; el del **Anexo de Nube no se movió** (`ba664e6f…e3b47`). Los textos **firmados** y el manifiesto **no se tocaron**.
> 
> **El registro.** La **S-02** quedó `CERRADA` **por resolución** del owner («resuelto por decisión del owner, sin ratificación externa»), con el escrito del abogado archivado como ratificación y **sin reabrir**. La tabla quedó en **25 solicitudes: 19 `EMITIDA`, 0 `RESPONDIDA`, 6 `CERRADA`**, con la **S-25** nueva (Owner, `EMITIDA`, vence 2026-11-30): **abrir la compuerta**. El mapa (M.6 y M.30) se reescribió y su tabla y su frase se regeneraron con el script.
> 
> **Medido.** Suite completa de `firma-service` (180 archivos): **2 698 tests, 2 696 pass, 0 fail, 2 skipped** (284 s). Test del generador **11/11**, test del script del conteo **17/17**, área de conservación **31/31**. Mapa **31 bloques · 31 cerrados · 0 pendientes**. Barrido de caracteres prohibidos: **0**. ASCII puro en los candidatos y en los tres programas del motor. EOL de `Historial.md` y `CONTEXT.md`: **sin cambio**.
> 
> **Un efecto lateral que la medición destapó (y que quedó corregido).** La primera corrida **reescribió el anexo firmado y su copia pública**: el §8 del Anexo de Encargo publica la fecha de `config/tabla-conservacion.json`, y el test que comprueba que el anexo del repositorio esté al día con sus fuentes **regenera ese archivo**. Al mover la fecha del config, la corrida tocó los dos textos que no se tocan. Se restauraron y la causa se corrigió: la fecha de la **tabla** (`actualizado_at`) no se mueve —es la que publica el texto firmado— y la de la **regla** va en su propio campo (`regla_de_apertura_actualizada_at`).
> 
> **Lo que NO cambia.** La compuerta sigue **CERRADA** (la S-25 es un acto del owner). La ratificación externa de L1, L2, L4, L5 y de las condiciones C1 a C4 sigue pendiente **en el mundo** (M.5, M.18, M.28/M.7), pero **no es requisito** para abrir la compuerta. Un texto suscrito no se corrige: se sustituye. La cola del owner es la misma, **más** el acto de abrir la compuerta.
 
> **El commit y el push.** Esta ronda queda en el **📦1066** (`40cd4891`, 25 archivos, +819 / −349) y la anotación de esta misma línea en el **📦1067**. El **📦1066** quedó **pusheado** a `origin/Dev` el 13-nov-2026, verificado con `git ls-remote origin Dev` (no con la referencia local, que dice lo que se pusheó, no lo que hay en el remoto); esta anotación viaja en el **📦1067**, que se pushea encima. Quedan **sin commitear** los dos `.txt` re-extraídos de `sgsst-electron-app/utils/`, que no son de esta ronda.

> **Lo que está en curso (cola del owner).** (1) **Firmar y actuar la S-25** (Owner, `EMITIDA`, vence 2026-11-30): es el acto que abre la compuerta. (2) **Suscribir y publicar la v1.4** con su huella real (**M.18**), con el manifiesto legal al día (**103 B** atras). (3) Los **19 actos `EMITIDA`** para empresas reales. (4) Las **5 ratificaciones externas** (M.5, M.18, M.28/M.7, M.31): ya **no son requisito** para abrir la compuerta, pero siguen pendientes en el mundo. (5) **Producción**: `proxy-addr 2.0.7` crítica, **236 archivos en 777**, la compuerta `FIRMA_EXIGIR_ANEXO_NUBE` apagada, solo ASEPLUS (empresa de prueba) y **0 comunicaciones** del canal. (6) El flake de privacidad de `tests/ultimos4-constancia.test.js`, sin triar.

> **🆕 13-nov-2026 (tarde, octava parte) — EL ABOGADO RESPONDIÓ POR ESCRITO A LAS CINCO SOLICITUDES: EL ESCRITO SE ARCHIVÓ, LA v1.4 SE REDACTÓ Y LA S-02 PASÓ A `RESPONDIDA` (24 SOLICITUDES: 18 `EMITIDA`, 1 `RESPONDIDA`, 5 `CERRADA`).**
>
> **Lo que llegó.** Un escrito de un abogado matriculado, de fecha 13-nov-2026, en respuesta a S-01, S-02, S-03, S-04 y S-23: **el núcleo normativo verificado** (doble papel de Google, transmisión y no transferencia, art. 26 de la Ley 1581 no activado, Circular 002 leída en su literal) y **la respuesta expresa a la pregunta de la región**: la condición de región United States **NO es una exigencia legal** del art. 24 num. 2 ni del art. 25 del Decreto 1377 —esos artículos no condicionan el país—, es **decisión conservadora de K+AIR**.
>
> **Lo que NO es.** El escrito **no es formal**: no lleva nombre, fecha de suscripción ni huella de un documento firmado. Por eso **no cierra ninguna fila**. Y la **S-02** —la compuerta de la tabla supletoria— queda **`RESPONDIDA`**, no `CERRADA`: la sustancia quedó validada (los 10 y 5 años son el sistema de archivo o retención documental del art. 2.2.4.6.13), pero el candado del código exige `validado_por` **y** `validado_at` reales, y el propio abogado escribió que **no los sustituye**. Las **cuatro** filas ya cerradas por resolución se **anotaron** con la nota de que el escrito **se archiva como ratificación, sin reabrir**.
>
> **Qué se cambió.** (1) El escrito quedó **archivado** en `respuesta-del-abogado-2026-11-13.md` (18 980 B), con el **original verbatim** de 8 451 B / `cf300b15…52c0e` y la nota de que **está truncado** (termina en «Las condiciones se sostienen:»; el punto 4 llegó aparte). (2) La **v1.4 se redactó con criterio interno**, con la autorización del owner, y los cambios entraron **por la fuente** (el dictamen L1 y el pedido de Backblaze) y los candidatos se **regeneraron**: `anexo-nube-v1.4.html` 111 462 B / `ba664e6f…e3b47` y `anexo-encargo-2026-11-12.html` 100 153 B / `d4df187a…4e2967`. Los textos **suscritos** (Nube v1.3 `fdd10551…`, Encargo 2026-11-11 `6308b1f7…`) y el manifiesto `d9b59699…` **no se tocaron**. (3) En la v1.4: el **Título V y la lista de países con nivel adecuado dejan de ser fundamento** (son marco sectorial de referencia y **no verificados**), la **región US queda como decisión conservadora**, la **transferencia del software a la Empresa sí cae en el supuesto (ii) de la Circular 002**, los **hechos contractuales del CDPA** quedan **pendientes de confirmación contra el contrato**, y el plazo de 48 h queda como **compromiso propio del Encargado**, no del CDPA. (4) Se corrigieron **dos defectos reales** del candidato anterior: un **párrafo roto con fragmento duplicado** en el §4 y la afirmación **sin la condición de la Ley Europea** del derecho de auditoría del §7.5.2(a) en el §8. (5) La **tabla**, el **mapa** (M.5, M.6, M.18, M.28/M.7, M.31) y el **guard** quedaron actualizados.
>
> **Medido.** Guard `contar-estados-meta-apertura.test.js`: **17/17**, con dos pruebas nuevas (el archivo del escrito y la redaction de la v1.4). Mapa: **31 bloques · 31 cerrados · 0 pendientes**, 24 solicitudes **18 `EMITIDA` / 1 `RESPONDIDA` / 5 `CERRADA`**. Candidatos en **ASCII puro** y sin costuras huérfanas. Texto vigente y manifiesto **intactos**.
>
> **La medición encontró un defecto de esta misma ronda (corregido el mismo día).** Dos pruebas de `generar-candidatos-v1.4.test.js` fallaron: el literal **B.8.5** del dictamen traía la fecha `2026-11-11` y el motor la cambiaba con un fragmento (`B6.4-535`) que había caído **dentro** del rango `L1-B85` y acababa reescribiendo el literal recién insertado: el **candidato** decía `2026-11-12` y el **dictamen** `2026-11-11` — **el texto que se iba a firmar no era el texto que estaba escrito**, y el generador no se quejó. La segunda falla era más tonta y también real: el motor llevaba un `§` (2 bytes) en una nota, y su propia cabecera afirma que el archivo es ASCII puro. Se corrigió **en la fuente**: el literal lleva ahora `2026-11-12` (la versión que este Anexo de Encargo suscribe), el fragmento **se eliminó**, la fila 535 de **B.6.4** quedó anotada como ya resuelta, y el `§` se escribió en ASCII. **Los candidatos no cambiaron de bytes** (`ba664e6f…e3b47` y `d4df187a…4e2967`): lo que cambió fue **de dónde salía** el texto. Se añadió el guard «ningún fragmento del motor reescribe el literal de una determinación», y **el mutante es el defecto completo** (dictamen con la fecha vieja **más** el fragmento): así mueren los dos guards. Los documentos que declaraban huellas viejas —el escrito al abogado y la revisión de asesoría— se **anotaron** con las vigentes. Ver PROMPT §5.46 y trampa 168.
>
> **Medido después de la corrección.** Suite completa de `firma-service` (180 archivos): **2 696 tests, 2 694 pass, 0 fail, 2 skipped** (183 s). Test del generador **10/10** (con el guard nuevo) y test del script del conteo **17/17**. Mapa **31 bloques · 31 cerrados · 0 pendientes**. Candidatos: **111 462 B / `ba664e6f…e3b47`** y **100 153 B / `d4df187a…4e2967`** — **sin cambios de bytes**: lo que cambió fue de dónde salía el texto. Texto vigente y manifiesto **intactos** (`fdd10551…`, `6308b1f7…`, `d9b59699…`). El motor `determinaciones-v1.4.js` **sí cambió** (22 902 B / `57b5298e…`), el generador `generar-candidatos-v1.4.js` **también** (sus diez `§` pasaron a `Seccion`: su cabecera afirma que es ASCII puro y el guard ahora lo comprueba — **14 549 B / `323d6d87…`**), y el dictamen L1 quedó en **114 882 B / `d77e6d8b…`**.
>
> **El commit y el push.** Esta ronda queda en el **📦1063** (`8294e973`, 22 archivos) y en el **📦1064** (`316fd0e2`), que anota el commit. Los dos quedaron **pusheados** a `origin/Dev` el 13-nov-2026: el remoto esta en **`316fd0e2`**, verificado con `git ls-remote origin Dev`.
>
> **Lo que esta en curso (cola del owner).** (1) **Enviar las 5 solicitudes** al abogado (**S-01** a **S-04** y **S-23**; cuatro vencen el **2026-11-20** y la **S-23** el **2026-11-27**) — el paquete ya declara las huellas re-medidas. (2) **Pedir el escrito formal** del abogado (nombre, fecha de suscripcion y SHA-256): es lo que cierra la **S-02** y ratifica **M.5**, **M.28/M.7** y **M.31**. (3) **Firmar el procedimiento** del canal de `fecha_terminacion` (**S-24**, vence 2026-11-20). (4) **Suscribir y publicar la v1.4** con su huella real (**M.18**) y actualizar el manifiesto legal, que va **103 B** atras. (5) **Produccion**: los **17 actos de ejecucion**, `proxy-addr 2.0.7` critica, los **236 archivos en 777** (`-perm -0002`; el chmod tiene que dejar cero escribibles por grupo y otros), la compuerta apagada y la verificacion del canal `fecha_terminacion` (**0 comunicaciones** medidas el 13-nov-2026).
>
> **Un hallazgo abierto de la medición.** En una de las **seis** corridas completas falló el test `la verificación pública NO muestra los últimos cuatro dígitos` (`tests/ultimos4-constancia.test.js`): el contexto público llevaba `7431`. **No se reproduce aislado** (13/13, y 0 en 40 corridas del diagnóstico) y las otras cinco corridas dieron **0 fail**: es un **flake intermitente**, no una regresión de esta ronda. Queda **pendiente de triaje** y **no se relajó** el test: relajarlo sin conocer la causa es tapar una fuga posible.

> **🆕 13-nov-2026 (tarde, séptima parte) — CUATRO SOLICITUDES SE CERRARON POR RESOLUCIÓN (S-01, S-03, S-04 Y S-23): LA TABLA QUEDÓ EN 24 — 19 `EMITIDA`, 5 `CERRADA`, 0 `RESPONDIDA`. EL CRITERIO QUEDÓ ESCRITO EN LA LEYENDA DE LA TABLA, EN EL MAPA Y EN EL PROMPT.**
>
> **Lo que decidió el owner.** Cerrar **por resolución**: cuando el problema de fondo quedó **resuelto y verificado en el repositorio**, la fila se cierra aunque el destinatario no conteste, y la anotación de la propia fila dice **«resuelto por decisión del owner, sin ratificación externa»** —el registro no finge una validación externa que no hubo—. Si la respuesta formal llega después, se **archiva como ratificación sin reabrir la fila**.
>
> **Qué se cambió.** La tabla (`tabla-de-solicitudes-2026-11-13.md`) sumó el criterio en su leyenda, las cuatro filas pasaron a `CERRADA` con su anotación, y la subsección «Cierres por resolución (13-nov-2026)» explica qué dice y qué no dice cada cierre. El mapa (`meta-para-abrir-a-empresas-reales-2026-11-12.md`) actualizó su blockquote, su frase de conciliación y el cuerpo de los bloques M.5, M.7, M.18, M.28 y M.31. El `PROMPT.md` actualizó la §5.40 (regla 1) y la §5.42 (título y regla 6 nueva). Los documentos que publicaban el conteo —guion de cierre, acta, decisiones de fondo, §8 de verificación y revisión de asesoría— quedaron con la cifra nueva.
>
> **Lo que NO cierra.** La **S-02** (la compuerta de la tabla supletoria): `retencion.js:632-664` exige `validado_por` **y** `validado_at` reales, y un marcador no los reemplaza —o el abogado valida con nombre y fecha, o el owner cambia la regla documentada, pero no en silencio—. La **S-24** (firma del owner sobre el procedimiento). El fondo del bloque **M.18** (suscripción y publicación de la v1.4 con huella real) y la **primera operación real** del canal en producción.
>
> **Medido.** Guard `contar-estados-meta-apertura.test.js`: **15/15**. Mapa: **31 bloques · 31 cerrados · 0 pendientes**, 24 solicitudes **19 `EMITIDA` / 5 `CERRADA`**. Suite canónica de `firma-service` (`--require ./tests/setup.js`, 180 archivos): **2 693 tests, 2 691 pass, 0 fail, 2 skipped** (305 s). La línea viva de este CONTEXT quedó actualizada sin tocar sus separadores (CRLF y CR-CR-CR-LF intactos).
> **🆕 13-nov-2026 (tarde, sexta parte) — EL PROCEDIMIENTO DEL CANAL QUEDÓ «PENDIENTE DE FIRMA DEL OWNER», Y ESO SE REGISTRÓ COMO LA S-24. ADEMÁS, ESTE CONTEXT PUBLICABA LA CIFRA DE LA RONDA ANTERIOR Y NADIE LO VIÓ.**
>
> **Lo que cambió.** El owner volvió a escribir las cinco decisiones del canal de `fecha_terminacion` y pidió aplicarlas. Al cotejar su texto con el procedimiento, **el contenido era el mismo** que ya estaba escrito desde la ronda anterior: la **S-22 no se reabre**. Lo que sí cambió: el **encabezado** del procedimiento («Decisiones 1-5 tomadas el 2026-11-13; pendiente de firma del owner (S-24) y de la validación del abogado (S-23)»), la advertencia de que las decisiones están «fuera del texto firmado por diseño; no lo modifican», el **ejemplo del Anexo A** (ahora el del owner) y el **§9.1**, que nombra la firma que falta. Huella nueva del procedimiento: **16 872 B / `5a817b38…e04e`**; el escrito de la S-23 ya declara esa.
>
> **La S-24.** «Pendiente de firma del owner» es un pendiente con dueño: es una **fila** (Owner, `EMITIDA`, vence 2026-11-20, verificada con el acta de la firma y su huella). La tabla pasa a **24 solicitudes: 23 `EMITIDA`, 1 `CERRADA`, 0 `RESPONDIDA`**; el mapa sigue en **31 · 31 cerrados · 0 pendientes**.
>
> **La deriva que se encontró.** La línea viva de este CONTEXT —la que describe la META— publicaba **22 solicitudes** con **21 `EMITIDA` y 1 `CERRADA`**, con la tabla ya en 23. El check de la ronda 20 no la vio porque buscaba la cifra en todo el CONTEXT y la satisfacía la **entrada histórica** de la ronda 20. Ahora la cifra se deriva de la **tabla** y se comprueba en la **línea viva**.
>
> **Medido al cierre de esta parte.** Test del script del conteo **15/15** (las dos nuevas: la S-24 y la línea viva), mapa **31 · 31 cerrados · 0 pendientes**, **24 solicitudes: 23 `EMITIDA` y 1 `CERRADA`**, suite **2 693 / 2 691 / 0 / 2** (180 archivos de prueba, `exit 0`, 318 s).
>
> **El commit.** `138a2b50` (📦1061, 20 archivos, +943 / −78). **Sin push**: `origin/Dev` sigue en `d8e59dcc` hasta que el owner diga «pushea».
>
> **Lo que sigue abierto.** La **validación del abogado** sobre el procedimiento (S-23, vence 2026-11-27), la **firma del owner** sobre el procedimiento (S-24, vence 2026-11-20), la respuesta a **S-01 a S-04** (vence 2026-11-20) y la **primera operación real** del canal con una empresa real.
> **🆕 13-nov-2026 (tarde, segunda parte) — LA REVISIÓN DE LA ASESORÍA YA ESTÁ APLICADA: la cita del Decreto 1377 se corrigió en la fuente, S-01 y S-04 llevan las dos preguntas al abogado, y el escrito enviable ya no manda huellas viejas. Las cuatro solicitudes siguen EMITIDA y 0 respondidas: una revisión no es la respuesta.**
>
> **La corrección.** Las definiciones de Transferencia y Transmisión del Decreto 1377 de 2013 están en el **art. 3**, no en el art. 2 (que es «Tratamiento de datos en el ámbito personal o doméstico»). Verificado el 13-nov-2026 en la compilación oficial de la Cancillería (Normograma) y en el PDF de la CVC. Se corrigió **en la fuente** (`dictamen-legal-l1-2026-11-12.md`, corrección **0.13**; `pedido-6-backblaze-v1-4-2026-11-12.md`) y los **dos candidatos se regeneraron** (103 390 B / `fae2b26b…d8b416` y 97 962 B / `7576b1a1…d9f3c`). Los textos **ya suscritos** no se tocaron: no tienen esa cita. El barrido del repositorio deja **9 coincidencias de la cita errada, todas intencionales** (la fila 0.13 que la traza, el registro de la asesoría y el guard del test).
>
> **Lo que se le pide al abogado ahora.** **S-01**: el contenido de la **Circular Externa 002 de 2025 no está verificado**, así que el pedido lo marca como **nuestra determinación** y **pide su confirmación expresa**. **S-04**: la condición de **región United States** del bucket queda como **decisión conservadora de K+AIR**, no como exigencia legal verificada, y se **pregunta de forma expresa** si es una cosa o la otra. El bucket se sigue creando en la región US igual.
>
> **El segundo defecto, en el mismo escrito.** Al corregirse la fuente, el dictamen L1 y el pedido 6 cambiaron de huella, y el documento enviable seguía declarando las viejas (`901b2ed9…` y `d5a44080…`). Ahora declara las reales (`f2e93023…` y `464914b5…`), y el verificador compara **la huella declarada con la real del archivo**.
>
> **Lo nuevo.** `docs/gestion-humana/firma-electronica/revision-asesoria-s01-s04-2026-11-13.md` (9 283 B). Regla nueva en `PROMPT.md` **§5.40** y trampa **161**. La entrada del acta del 12-nov se **anotó**, no se reescribió.
>
> **Medido al cierre de esta parte.** Test de los candidatos **9/9** (con guard nuevo que falla si la cita errada reaparece en los dos textos firmables), mapa **30 · 30 cerrados · 0 pendientes**, **21 solicitudes EMITIDA** y 0 respondidas, suite **2 689 / 2 687 / 0 / 2** (180 archivos de prueba, `exit 0`, 325 s).
>
> **La cola no cambia.** El owner envía las 4 solicitudes al abogado (vence el **2026-11-20**) y ejecuta las 17 de ejecución; el abogado responde S-01 a S-04; producción alinea el manifiesto con el despliegue.

> **🆕 13-nov-2026 (tarde, cuarta parte) — LAS CINCO DECISIONES DEL PROCEDIMIENTO DEL CANAL YA ESTÁN ESCRITAS (S-22 CERRADA), Y EL PEDIDO QUE FALTA —QUE EL ABOGADO VALIDE EL PROCEDIMIENTO— QUEDÓ REGISTRADO COMO S-23.**
>
> **Lo que respondió el owner.** Las cinco decisiones del §9 de `procedimiento-canal-fecha-terminacion-2026-10-31.md` —que el 13-nov se habían registrado como la solicitud **S-22**— quedaron **escritas** en el procedimiento, cada una en su sección: **§3.1** (el operador es una persona administradora de K+AIR, nombrada en `X-Admin-Actor`, por cuenta de la Empresa y sobre su instrucción y evidencia), **§3.2** (el origen de la novedad es la Empresa y la ejecución es de K+AIR), **§4** (la guía de aceptación de la evidencia: texto de hasta 1 000 caracteres con cuatro datos mínimos), **§5a** (plazo máximo de espera de 30 días calendario desde el cese) y **§5b** (revisión mensual, el primer día hábil, con aviso a los 30 días y reporte al representante legal a los 90). La guía quedó como **Anexo A**, con un ejemplo que se acepta y uno que no.
>
> **El conteo se movió.** La tabla pasó de **22 solicitudes** a **23**: **22 `EMITIDA` y 1 `CERRADA`**. La S-22 se cerró porque la respuesta **se aplicó y se verificó**, que es lo que dice el ciclo de la tabla. El mapa **no cambió de estado** (31 bloques · 31 cerrados · 0 pendientes): un cierre por solicitud sigue siendo un cierre por solicitud, y lo que falta del bloque M.31 se dice en su cuerpo. La frase de conciliación la regenera el script: «22 EMITIDA, 1 CERRADA».
>
> **El hueco que faltaba, y que era del abogado.** El §9 del procedimiento tiene dos mitades: la del owner (las cinco decisiones) y la **del abogado** (que valide el procedimiento como evidencia del canal del §6 del Anexo de Encargo — el punto 1.3 de su plan de cierre). **Esa segunda mitad nunca se le había pedido por escrito**, así que no tenía bloque, ni fila, ni dueño, ni fecha: era un hueco invisible. El 13-nov-2026 se emitió la **S-23**, con su propio documento (`solicitud-al-abogado-validacion-procedimiento-2026-11-13.md`), que vence el **2026-11-27**.
>
> **Medido al cierre de esta parte.** Test del script del conteo **13/13** (la nueva comprueba que la S-23 existe con la huella real del procedimiento que se envía), mapa **31 · 31 cerrados · 0 pendientes**, **23 solicitudes: 22 `EMITIDA` y 1 `CERRADA`**, suite **2 691 / 2 689 / 0 / 2** (180 archivos de prueba, `exit 0`, 357 s).
>
> **Lo que sigue abierto.** La **validación del abogado matriculado** sobre el procedimiento (S-23), la respuesta a **S-01 a S-04** (vencen el **2026-11-20**) y la **primera operación real del canal** con una empresa real: hoy hay **0 comunicaciones, 0 eventos y 0 filas** con el hold `fecha_cese_pendiente` (medido por SSH el 13-nov-2026). La cola del owner no cambia: envía las 5 solicitudes al abogado y ejecuta las 17 de ejecución.
>
> **🆕 13-nov-2026 (tarde, tercera parte) — HABÍA UNA DECISIÓN DEL OWNER QUE NO ESTABA EN NINGÚN REGISTRO: las cinco del procedimiento del canal de `fecha_terminacion`. Ahora están como S-22 y como bloque M.31.**
>
> **Lo que pasó.** La pregunta «¿hay algo pendiente por decisión?» encontró **cinco decisiones del owner** que ningún documento del cierre registraba: las del §9 de `procedimiento-canal-fecha-terminacion-2026-10-31.md`, que sigue con el estado «pendiente de firma y de que el owner lo valide». Son: **quién es el operador**, **si el llamante es la Empresa o K+AIR**, **qué evidencia se acepta**, **el plazo máximo de espera** y **la frecuencia de la revisión periódica**.
>
> **El código existe; el papel no.** `src/services/fechaTerminacion.js`, migraciones 052 y 053, y `tests/fecha-terminacion-canal.test.js`: todo implementado. Lo que falta es el papel, y sin él el §6 del Anexo de Encargo queda sin procedimiento. El owner decidió registrarlo: **S-22** en la tabla de solicitudes y **M.31** en el mapa.
>
> **El conteo se movió con el registro.** El mapa pasó de **30 a 31 bloques** (31 cerrados / 0 pendientes) y la tabla de **21 a 22 solicitudes** (las 22 `EMITIDA`, 0 respondidas). Las cifras de las rondas 16 y 17 quedaron como registros con su fecha; los documentos que publican la cifra vigente se actualizaron.
>
> **Medido al cierre de esta parte.** Test del script del conteo **11/11**, mapa **31 · 31 cerrados · 0 pendientes**, **22 solicitudes EMITIDA** y 0 respondidas, suite **2 689 / 2 687 / 0 / 2**.
>
> **La cola no cambia.** El owner envía las 4 solicitudes al abogado (vence el **2026-11-20**) y ejecuta las 17 de ejecución; ahora además **escribe las cinco decisiones de S-22** (vence el **2026-11-27**); el abogado responde S-01 a S-04 y valida el procedimiento del canal; producción alinea el manifiesto con el despliegue.

> **🆕 13-nov-2026 (tarde) — EL MAPA CAMBIÓ DE CRITERIO: un bloque cierra cuando el pedido está emitido y medido. Quedó en 30 cerrados / 0 pendientes, con 21 solicitudes EMITIDA y 0 respondidas. Y esto NO dice que el servicio pueda abrirse a empresas reales.**
>
> **Lo que pidió el owner.** «no has cumplido la solicitud aún de cerrar todos los pendientes por solicitudes hacia el abogado, seguimos teniendo los mismos pendientes sin cerrar». En el cuestionario de la jornada fijó dos reglas: **«cierra al emitirse la solicitud»** (el bloque cierra cuando el pedido sale; la respuesta del tercero se sigue en una tabla de solicitudes con estado y fecha) y **«emitida hoy, pendiente tu envío»** (la solicitud al abogado queda registrada como **emitida el 13-nov-2026**, con fecha, huella y destinatario; el envío lo hace el owner).
>
> **Los dos documentos nuevos.** `docs/gestion-humana/firma-electronica/tabla-de-solicitudes-2026-11-13.md`: las **21 solicitudes** (S-01 a S-21) con destinatario, qué se pide, cómo se verifica, estado y fecha límite — **4 al abogado matriculado** (vencen el **2026-11-20**) y **17 de ejecución** del owner y del equipo. `docs/gestion-humana/firma-electronica/solicitudes-al-abogado-2026-11-13.md`: el **documento enviable** con las 4 solicitudes al abogado, cada una con su insumo, su ruta, sus bytes y su SHA-256.
>
> **Lo que NO se hizo.** No se envió nada: el envío lo hace el owner por su canal, y la nota al abogado del 1-nov no se reescribe. Las 21 quedan **EMITIDA** y **0 respondidas** hasta que el destinatario conteste y el owner registre la respuesta. **Nunca se le había pedido** al abogado ratificar L1–L7, validar la tabla de conservación por escrito, revisar y redactar la v1.4 ni ratificar la cláusula de Backblaze: eso es lo que las cuatro solicitudes de ahora piden.
>
> **El mapa.** Los 21 bloques PENDIENTE o PARCIALMENTE se reescribieron con **qué pedido salió, a quién, con qué fecha y quién lo tiene**; la tabla la regenera el script (**30 · 30 cerrados · 0 pendientes**), la leyenda dice que el mapa **no afirma que el servicio pueda abrirse a empresas reales**, y el gate **falla** si un bloque invoca una solicitud inexistente o si hay una solicitud que ningún bloque invoca.
>
> **Medido al cierre.** Suite **2 688 / 2 686 / 0 / 2** (180 archivos de prueba, `exit 0`, corrida en solitario), mapa **30 bloques · 30 cerrados · 0 pendientes**, **21 solicitudes EMITIDA** y 0 respondidas, paquete del abogado **14 de 14**, manifiesto del repo sin cambios.
>
> **La cola.** El owner envía las 4 solicitudes al abogado (vence el 2026-11-20) y ejecuta las 17 de ejecución (bucket Backblaze B2 en la región US, Google LLC, P3, P6, el `chmod` de los 777, el despliegue del 📦1051, `FIRMA_EXIGIR_ANEXO_NUBE` al final, la primera firma de una empresa real); el abogado responde S-01 a S-04; producción alinea el manifiesto con el despliegue.

> **🆕 12-nov-2026 (tarde) — el servicio ya está sano y con los instrumentos EJECUTADOS, pero NO está abierto: la meta para abrirlo a empresas reales quedó trazada y medida (30 puntos, 10 bloqueos duros).**
>
> **Lo que hay hoy.** El Acuerdo v1.6 está publicado y el **P8 se ejecutó en producción**: el Anexo de Nube v1.3 y el Anexo de Encargo 2026-11-11 están **suscritos y contrafirmados** el 12-nov-2026, con sus actas. Los **dos gates** dan `listo: true` (42 ítems, 40 `ok`, **0 bloqueantes**), el servicio está `active` con `NRestarts = 0`, `/health` responde 200, y el sitio público sirve exactamente las huellas suscribidas. La suite: **2 684 tests · 2 682 pass · 0 fail · 2 skipped** (corrida del 12-nov por la noche), y esta **vinculada a un commit**: el 12-nov por la manana se corrio tambien desde un clon limpio de `e4dd5f31` y dio lo mismo que la corrida de esa manana (2 665 / 2 663 / 0 / 2).
>
> **Lo que NO hay: una empresa real.** La única empresa en producción es **ASEPLUS CARIBE S.A.S., y es de prueba**. El alta de un cliente real, su suscripción de los anexos, su primera solicitud de firma y su primera constancia **no las ha recorrido nadie**.
>
> **La META (el documento que hay que leer antes de tocar nada).** `docs/gestion-humana/firma-electronica/meta-para-abrir-a-empresas-reales-2026-11-12.md`: **31 puntos** —**10 bloqueos duros**, 8 condiciones de apertura y 13 riesgos y deuda—, cada uno con su estado, su evidencia y **quién lo tiene**. A esa fecha: **9 cerrados, 21 pendientes** (el 13-nov el criterio de cierre cambió y el conteo quedó en **31 cerrados / 0 pendientes**, con **25 solicitudes: 18 `EMITIDA`, 0 `RESPONDIDA` y 7 `CERRADA`** —S-22 por respuesta aplicada; S-01, S-02, S-03, S-04 y S-23 por resolución el 13-nov-2026, con la anotación «resuelto por decisión del owner, sin ratificación externa»; y la S-02, que el escrito no formal del abogado matriculado del 13-nov-2026 dejó respondida y que el owner cerró por resolución al declarar que la validación escrita de un tercero ya no es requisito—: ver la entrada del 13-nov-2026 de arriba). La tabla resumen **no se escribe a mano**: la regenera `firma-service/scripts/contar-estados-meta-apertura.js`, que **falla** si el documento no cuadra con su propio conteo.
>
> **Los diez bloqueos duros, en una línea cada uno:** (1) no hay ninguna empresa real suscrita; (2) la compuerta `FIRMA_EXIGIR_ANEXO_NUBE` sigue **apagada**, pero la validación escrita **ya existía** (decisión C del owner, 5-nov) y el **preflight real dio OK**: falta **solo el acto** de encenderla; (3) el caso real del buzón corporativo nunca ha ocurrido **en producción** (0 asientos `OTP_MEDIO_CORPORATIVO`); (4) la autorización operativa del representante legal (A4) está sin firmar; (5) la ratificación externa del abogado (J6, J7, J8); (6) la tabla supletoria de conservación PREPARADA, con su compuerta cerrada a propósito: la validación escrita ya no es requisito y la abre un acto fechado del owner (S-25); (7) no hay copia de los respaldos fuera del servidor; (8) el 📦1051 no está desplegado, y producción sigue con `proxy-addr 2.0.7` (**la crítica**) y `express 4.22.2`; (9) **el código que corre es escribible por cualquiera**: `app/` y `app/src/` en 777, con 236 archivos; (10) **el flujo electrónico completo nunca se ha ejercitado contra el código de hoy** (la última firma electrónica es del 6-nov).
>
> **Los dos que más pesan son los que el abogado ya había marcado.** El (9) es **el único punto que él marcó como bloqueante** el 31-oct-2026 y seguía igual cuatro meses después, con el agravante de que el servicio corre como `kairfirma`: no es desorden de permisos, es una vía de escalamiento. Y hay uno nuevo: el **Anexo de Nube v1.3, ya firmado, se contradice a sí mismo** (MFA y contraseña de aplicación) y afirma que sus propios actos «están pendientes». Un texto suscrito no se toca: hace falta una **v1.4 del Anexo de Nube y el Encargo que la remite**, con huella propia y firma de nuevo.
>
> **Lo que quedó medido y antes no estaba medido.** El **§7 del `SECURITY.md`** (39 casillas de pre-producción) se midió una por una contra el código y el servidor: **19 CERRADO, 9 PARCIALMENTE, 11 PENDIENTE** (`verificacion-cierre/seccion-7-security.md`). El **cuadro canónico** de 96 requisitos se reconcilió con lo medido: de 62 cerrados a **77 cerrados** sobre 96. Y el **T6** (el caso del buzón corporativo rechazado) **se produjo** contra el código desplegado, con su asiento, sobre una copia aislada, con producción intacta y demostrado.
>
> **Lo que el owner tiene que hacer, porque nadie más lo puede hacer:** el `chmod` de los 777 y el despliegue del 📦1051 **con `npm ci`** (los dos con `sudo`); la firma de A4; el **destino del respaldo off-site**; los tres alias de Workspace (P3) y la revocación de la credencial anterior (P6); las firmas de los anexos reemitidos (v1.4 del Nube y el Encargo que la remite: la decisión de reemitirlos **ya está tomada**, lo que falta es la redacción del abogado y las firmas); el `grep` del `.env` para dejar constancia del `TRUST_PROXY` real; y **encender `FIRMA_EXIGIR_ANEXO_NUBE`**, que es **el acto de apertura**: hoy el ítem `empresas_nube` es un `aviso` y no bloquea, y encendido pasa a bloquear, que es exactamente el control que pidió el abogado.
>
> **Y lo que sigue en la cola, con responsable:** Node 22 en el servidor (hoy corre Node 20 y funciona; si se sube, hay que recompilar `better-sqlite3`), la ratificación externa del abogado, la v1.1 del Nube que quedó suscrita y sin contrafirma, la decisión sobre la Circular 002/2025 y el RNBD, y el sello de versión del despliegue.

> **Lo que cambió en la tarde del 12-nov (y corrige una afirmación de la mañana).** El mapa decía que a la compuerta del Anexo de Nube le faltaba «la validación escrita que el propio código exige». **No le faltaba: ya existía**, y es del 5-nov-2026 (la decisión C del owner, con su orden obligatorio). La validación que el código exige es el **preflight**, y el preflight **nunca se había corrido contra producción**. Corredo el 12-nov a las 19:56Z (contra una copia de la base, sin abrir la original en escritura) dio **exit 0**: el texto vigente con huella coincidente y una empresa activa con el Anexo de Nube suscrito **y contrafirmado**. **De la decisión y de la validación no falta nada: falta el acto** de encender la bandera.
>
> **Ahora se puede saber qué código corre.** El servidor no tiene `.git` (el despliegue es por copia de archivos) y el `/health` devuelve un `kair_version` fijo, así que se comparó el sha256 de cada archivo desplegable con el del repositorio: **247 archivos en común, 6 diferentes, 0 sobrantes**, y las 6 son `package.json`, `package-lock.json` y cuatro archivos auxiliares o de despliegue — **todo `src/` es byte a byte el de `264d08df`**. Eso quedó como control reproducible (`firma-service/scripts/comparar-despliegue.js`, con su test 6/6).
>
> **Las tres actas que faltaban ya existen** (`verificacion-cierre/acta-comprobacion-servidor-2026-11-12.md`, `acta-despliegue-2026-11-12.md` y `acta-cierre-checklist-2026-11-12.md`), con el resultado medido además en el runbook (§5.1.4). Con eso el cuadro canónico sube a **77 cerrados / 19 pendientes**. Y la suite se reprodujo ademas **desde clon limpio** (tres corridas, 0 fallos, acta `verificacion-cierre/t1-corrida-desde-clon-limpio.md`), con la §7 del runbook ya publicando la cifra vigente (**2 684 / 2 682 / 0 / 2**, corrida del 12-nov por la noche). Y la prueba de la T7 (reversión) **encontró un defecto real**: el borrado por rango de `gh_consentimientos_firma` no borraba antes sus eventos, y la FK lo bloqueaba; **corregido** el 12-nov.
>

> **🆕 12-nov-2026 (noche, 3) — CIERRE DE LA JORNADA: la mesa L1 a L7 quedó cerrada por determinación, la v1.4 se armó con ese texto, y la ronda quedó commiteada en `d41f2cda` (📦1058), sin push.**
>
> **Lo que hay que saber al retomar.** Las siete decisiones están **escritas**: `dictamen-legal-l1-2026-11-12.md` (L1), `dictamen-legal-2026-11-12-tandas-2-y-3.md` (L2, L3, L6, L7) y `pedido-6-backblaze-v1-4-2026-11-12.md` (L4, L5). De fondo: **Google LLC** es la entidad contractual y tiene doble papel (Responsable sobre la cuenta y la telemetría, Encargado sobre los datos del cliente); la operación con Google y con Backblaze es **transmisión internacional a un Encargado**, no transferencia, así que **no se activa el art. 26**; **P1 cerrado**; el CDPA se identificó por huella con efectividad 10-nov-2026; Backblaze es **subencargado** y el bucket va en la región **United States**.
>
> **Lo que NO se tocó, y es lo que hay que respetar.** El **manifiesto legal** sigue en `d9b59699…c9097b`: sus afirmaciones pendientes se corrigen **al firmar** la v1.4. `legal/` sigue intacto (la v1.3 y el Encargo del 2026-11-11, vigentes y suscritos) y `sitio/` también. Los dos instrumentos nuevos están en `candidatos-v1.4/` como **copias no firmables**: el abogado los reescribe y firma.
>
> **El conteo del mapa no se movió: 30 bloques, 9 cerrados / 21 pendientes** (10 PENDIENTE y 11 PARCIALMENTE). Cerrar una determinación escrita no es cumplir un acto de tercero: **M.15 y M.20** CERRADOS; **M.5, M.6, M.7, M.14 y M.18** PARCIALMENTE porque falta firma, credencial, ventana o respuesta.
>
> **La cola de arranque, en orden.** (1) El **owner** crea la cuenta y el bucket Backblaze B2 en la región **United States** y deja la frase de cifrado **fuera del servidor y fuera del bucket**. (2) El **abogado matriculado** ratifica L1 a L7, llena `validado_por` y `validado_at`, y firma la v1.4. (3) Recién entonces se enciende `FIRMA_EXIGIR_ANEXO_NUBE`, y después el despliegue del 📦1051 con `npm ci --omit=dev`.
>
> **Lo que la ronda dejó medido.** Suite **2 684 / 2 682 / 0 / 2** (reproducida sobre el commit), verificación de cierre **sin inconsistencias**, barrido final **30 archivos / 0 problemas**, y un guard nuevo que exige que los dos programas de la v1.4 sean **ASCII puro, LF y sin BOM** (mordía: una sola tilde los pone en rojo).

> **🆕 12-nov-2026 (noche, 2) — la mesa legal L1 a L7 quedó cerrada por determinación, y la v1.4 se armó con ese texto.**
>
> **Lo que pidió el owner:** «el agente legal debe cerrar las decisiones pendiente L1…L7, no generar planes, debe cerrarlas; el agente worker cumple el trabajo que el agente legal propone, y el agente general las valida». Así se hizo, en tres tandas, y las determinaciones están **escritas** (no son planes):
>
> - **L1 (J6, papel de Google)**: la entidad contractual es **Google LLC** (se determina por el **perfil de pago** de la cuenta, no por la lista de subprocesadores: Google Ireland Limited figura como subprocesador de centro de datos en Irlanda, no como parte del Acuerdo). Google es **Responsable** (art. 3(e) Ley 1581) sobre la cuenta del administrador de Workspace y la telemetría, y **Encargado** (art. 3(d)) sobre los datos del cliente que salen por el canal, donde «Subencargado» es **figura contractual** y no categoría legal. La operación del canal de correo es una **transmisión internacional a un Encargado** (art. 3 num. 5 del Decreto 1377 de 2013), **no una transferencia**: **no se activa el art. 26 de la Ley 1581 de 2012** y rigen el **art. 24 num. 2** y el **art. 25** del Decreto 1377, con el numeral 3.2 del Título V de la Circular Única como marco. **P1 está cerrado**; el CDPA **no declara fecha de versión** (se identifica por huella SHA-256) y su efectividad es el **10-nov-2026** (la aceptación, por el §2); el derecho de auditoría del **§7.5.2(a) no se activa** (está condicionado a la Ley Europea); **Estados Unidos es uno** de los países posibles, no el único; y el CDPA **no fija plazo de 24 h ni de 48 h** (el de 48 h del Encargo es compromiso propio de K+AIR). Le hizo **trece correcciones** al encargo (la **0.13** del 13-nov-2026: las definiciones de Transferencia y Transmisión del Decreto 1377 de 2013 están en el **art. 3**, no en el art. 2).
> - **L2, L3, L6 y L7**: la Circular 002 de 2025 **no aplica al canal de correo** (sí al segundo supuesto, la transferencia del software) y el **RNBD es obligación de la Empresa (Responsable)**, por sus propios activos (los **19,09 UVT** del expediente son de Gesstiar S.A.S. y son una declaración, no un certificado); los plazos de la tabla supletoria **se validan con cuatro condiciones** (C1 a C4) y la tabla tiene **ocho** categorías, no cinco; la v1.1 **no se contrafirma** (eso sería fabricarlo), pero **«bajo la v1.1 no se trató dato alguno» no se sostiene** (hubo una firma completada el 6-nov), así que el expediente **declara** el tratamiento; y la variable del `.env` **no es un interruptor** y no puede presentarse como control.
> - **L4 y L5**: el respaldo en Backblaze B2 es **transmisión internacional**, no transferencia (el art. 26 no se activa; el art. 24 num. 2 exonera de informar y de consentir al Titular), Backblaze **es subencargado** y entra en el **§4** del Nube y el **§5** del Encargo (el **§11** es «Referencias normativas»), y el bucket **debe crearse en la región US**.
>
> **Los documentos:** `docs/gestion-humana/firma-electronica/dictamen-legal-l1-2026-11-12.md` (L1, con el texto literal HTML y los pasajes que quedan incoherentes si no se actualizan), `dictamen-legal-2026-11-12-tandas-2-y-3.md` (L2, L3, L6, L7), `pedido-6-backblaze-v1-4-2026-11-12.md` (L4, L5), `nota-expediente-v1-1-2026-11-12.md` (la constancia de L6) y `acta-cierre-mesa-l1-l7-2026-11-12.md` (el acta de cierre de la mesa).
>
> **Lo que hizo el worker de código, medido:** C1 a C4 **en el código** (`retencion.js`), con **seis pruebas nuevas**; la compuerta de conservación **cerrada por código** (exige `validado_por` **y** `validado_at` **y rechaza el marcador «PENDIENTE…»**, porque un marcador no es una validación escrita) y `aplicacion.activada` sigue en `false`, con el nombre del abogado **sin inventar**; el comentario de `src/config.js` que dice que la variable es inerte, el bloque obsoleto de `publicFlow.js` corregido («SIEMPRE ACTIVO») y el comando del `.env` escrito en el runbook y en la guía de migración; y los **candidatos de la v1.4 y del Encargo 2026-11-12** armados con el generador, con las anclas literales de L1 y de L5/L4, **más el test que el generador no tenía** (anclas que casan exactamente una vez, textos vigentes y manifiesto intactos byte a byte, idempotencia).
>
> **El conteo del mapa NO cambia: 30 bloques, 9 cerrados y 21 pendientes.** No es inacción: un bloque cierra cuando lo que su texto dice que falta está **hecho y medido**, y en los cinco bloques que dependían de un tercero lo que falta es **firma, credencial, ventana o respuesta** (cerrarlos por decreto del agente legal sería un **verde falso**). Lo que sí cambió es el **«qué falta»** de M.5, M.6, M.15, M.18 y M.20: ya no dice «falta la determinación» sino el **acto concreto, con su responsable**.
>
> **Dos cosas que no se hicieron, y por qué:** el **manifiesto legal no se tocó** (su huella está registrada en el expediente; sus afirmaciones —la entidad de Google, la fecha de efectividad del CDPA— se corrigen **al armar y firmar la v1.4**, con la huella real, porque un manifiesto que declara un texto que nadie ha suscrito es un gate mintiendo en verde), y **ningún texto suscrito se reescribió** (la v1.4 son copias nuevas, en `candidatos-v1.4/`, marcadas **no firmables**).
>
> **La lección de la ronda (en `BITACORA.md`):** dos corridas de la suite en el **mismo árbol** se arruinan entre ellas, y medir una línea base con `git stash` en el árbol de trabajo mueve el árbol de verdad. La línea base que salió con 26 fallos era **ruido de concurrencia**; la cifra que se publica es la de la corrida **en solitario**.
> **🆕 12-nov-2026 (noche) — las siete decisiones de fondo están tomadas; el manifiesto se contradecía a sí mismo y quedó corregido.**
>
> **El owner delegó la toma de las siete decisiones y el equipo las tomó** (documento: `docs/gestion-humana/firma-electronica/decisiones-de-fondo-2026-11-12.md`). Dos **cierran** y cinco quedan **a medias** porque lo que falta es una firma, una credencial o la respuesta de un tercero. El mapa pasó de **5 cerrados / 23 pendientes** a **9 cerrados / 21 pendientes**; la tabla la regenera el script y **falla** si no cuadra.
>
> **M.15 cerrado: la v1.1 del Nube, suscrita y sin contrafirma, queda como registro histórico.** No se contrafirma retroactivamente: contrafirmar un acto que no ocurrió sería fabricarlo. La ratificación del abogado se pide, pero no bloquea. **M.20 cerrado: `FIRMA_EXIGIR_MEDIO_PERSONAL_OTP` se conserva inerte** y ningún documento puede tratarla como interruptor (el rechazo del buzón corporativo es incondicional desde la v1.2); se corrigieron los tres documentos que mentían.
>
> **M.7 decidido: el respaldo fuera del servidor va a un bucket S3-compatible de Backblaze B2** con `rclone` y retención de 30 días (no a Google Drive: es el proveedor del correo). Y se corrigió un defecto real: la rama `rclone` comparaba contra **`rclone hash`, un comando que no existe**, así que el método **nunca podía dar una copia por buena**; ahora la huella del destino se calcula descargando el objeto y hasheándolo con SHA-256. **M.14: la ventana de Node 22 se mantiene** y su colisión real quedó identificada (el cron de salud reinicia el servicio cada 5 minutos); el prebuild ABI 127 **ya se probó en esa máquina**: carga y responde `SELECT 1` bajo Node 22, y Node 20 lo rechaza.
>
> **M.18: se reemite ahora** el Anexo de Nube v1.4 y el Encargo que la remite. Los **candidatos** están armados mecánicamente y marcados como **no publicados y no firmables**: la redacción final es del abogado y la firma es del owner. **El pedido al abogado va en un solo escrito**, con cinco puntos concretos y su insumo medido.
>
> **El manifiesto: el repositorio ya no es byte a byte igual al de producción, y la diferencia está escrita.**
> **El agente legal resolvió lo que quedaba, y su respuesta destapó dos defectos de fondo que ya están corregidos.**
> Dos workers con la skill `asesoria-legal-sg-sst` del repo (**solo consulta**) resolvieron los cinco puntos
> que seguían de la mesa del abogado (L2, L3, L6, L7 y el nuevo L5), con la base normativa verificada en
> fuente oficial el 12-nov-2026. Sus entregables quedaron en el repo:
> `docs/gestion-humana/firma-electronica/dictamen-legal-2026-11-12-tandas-2-y-3.md` y
> `docs/gestion-humana/firma-electronica/pedido-6-backblaze-v1-4-2026-11-12.md` (este último con el texto
> **literal** de las tres adiciones para la v1.4 y el esquema de 16 cláusulas para el contrato con el
> proveedor).
>
> **Dos defectos reales, corregidos y medidos.** **M.29:** la poda del respaldo en el destino borraba por
> edad sin mirar el deber legal de conservación, mientras que la poda local sí lo respeta —el destino
> conservaba **menos** que la copia local, y el §3 del Anexo de Nube v1.3 le promete al Titular que un hold
> «obliga a conservar sus respaldos». Corregido con `hay_hold_legal()` y probado en el servidor (4 de 4
> casos); además, la poda dejó de tragarse su propio fallo. **M.30:** la compuerta de conservación se
> podía abrir con la bandera sola, porque `validado_por` y `validado_at` **no los leía ningún código**;
> ahora `_tablaActivada()` los exige, con tres pruebas nuevas.
>
> **Y seis afirmaciones del propio expediente quedaron corregidas** (ocho categorías y no cinco en la tabla
> supletoria; la regla `CUSTODIA_20_ANOS` que sigue en el código; el §8.6 que no tiene un «compromiso
> contractual de 20 años» sino el piso legal desde el cese; «la Circular 002/2025 no aplica» que era
> demasiado amplia; «bajo la v1.1 no se trató dato alguno», que **no se sostiene** porque hubo una firma
> electrónica completada el 06-nov; y la ficha publicada, que ya decía la verdad).
>> **La decisión de M.7 abrió un punto que el mapa no tenía: la transferencia internacional del respaldo (M.28).** Backblaze B2 está en EE. UU., así que copiar los respaldos ahí puede ser una **transferencia internacional** de datos personales (art. 26 de la Ley 1581 y art. 24 del Decreto 1377) y Backblaze puede quedar como **subencargado** que debe entrar en la lista de proveedores del §11 del Anexo de Nube. **Es acto del abogado**: el equipo dejó el insumo ya medido (los `.enc` salen cifrados con GPG simétrico AES256, la frase de cifrado nunca sale del servidor, el destino no ve texto claro y la copia se verifica por SHA-256) y el pedido, con sus cuatro preguntas, es el **punto 6** de la nota al abogado. **La activación de la copia queda condicionada** a esa determinación: una vez que hay una copia de datos personales en el exterior, **retirarla después no la deshace** — el proveedor ya tuvo los bytes. El mapa pasó de **27 a 28 bloques** y de **20 a 21 pendientes**. Las dos notas del manifiesto de producción dicen «NO esta suscrito» mientras el propio bloque declara `firmado: true` y `contrafirmado: true` con la fecha del 12-nov; los dos actos **existen en la base de producción**. El repositorio lleva ya la corrección (`d9b59699…c9097b`) y **el despliegue es lo que alinea los dos** (`191c08b8…a4013f`). En el camino se corrigió un defecto del script del manifiesto: empujaba a `versiones_firmadas` la firma del texto vigente, que quedaba registrada **dos veces**. Ahora hay **dos pruebas de regresión** que lo fijan.

> **🆕 9-nov-2026 (tarde) — el punto 2 del plan de la línea legal quedó cerrado en el código y en los documentos; el "pendiente de Google" del gate ya no es el de la cuenta de consumo:**
> El plan para **cerrar el punto 2** (migrar el correo transaccional de Gmail Consumer a Google Workspace con DPA, alinear los dos anexos, el manifiesto, el gate y la configuración, y re-suscribir) se ejecutó de punta a punta. El hallazgo de fondo no era la cuenta de correo: era que **los controles comparaban el estado con una fecha o con una ruta escrita a mano, en vez de con el texto vigente**. Tres correcciones, que quedaron como trampas **137**, **138** y **139** de PROMPT.md:
>
> **1. El gate decía "Anexo firmado" sin mirar qué se había firmado.** `firmadoOk` exigía `firmado`, fecha, versión, hash y evidencia, pero no comparaba esa suscripción con el **modelo vigente**: con la v1.2 publicada, el gate habría seguido citando la suscripción de la v1.1. Ahora la suscripción se contrasta contra (versión, huella) del texto vigente, y **lo mismo se hizo con el Anexo de Encargo**, que tenía el mismo defecto. La fecha dice *cuándo*; la huella dice *qué*.
>
> **2. La compuerta miraba un archivo que el servicio no firma.** `RUTAS_DEFAULT.anexoNube` apuntaba a `legal/anexo-nube-v1.1.html` con la ruta escrita a mano, mientras el módulo que suscribe declaraba la suya. Ahora la identidad del texto vigente vive en **un solo lugar**: el módulo nuevo `src/services/anexoNubeModelo.js` (versión, ruta y huella real), que leen el servicio que suscribe, la compuerta, el preflight y la habilitación de la Empresa. No puede vivir en `anexoNube.js` porque ese módulo requiere a `empresa.js`, y `empresa.js` lo necesita para comprobar que la Empresa suscribió el texto vigente: importarlo desde ahí sería un ciclo.
>
> **3. El ítem que ya no aplicaba se contaba como pendiente.** El ítem legado `google_dpa` (el vínculo con Google **bajo la cuenta de consumo**) pasó a `no_aplica`: ni en `ok` (verde falso) ni en pendiente (bloqueo permanente sin salida). El ítem vigente es `mail_provider_dpa`, y la devolución/supresión y la auditoría ya no tienen la rama de "el de consumo es aceptable".
>
> **El instrumento no se llamaba "DPA".** La URL que daba el plan (`workspace.google.com/terms/dpa_terms/`) devuelve **404**. El instrumento vigente es el **Cloud Data Processing Addendum (CDPA)**, texto del **30 de octubre de 2026**, con URL canónica `admin.google.com/terms/apps/8/1/en/dpa_terms.html`; se descargo, se verifico y se registraron sus tres huellas SHA-256. Todo quedó escrito en `docs/gestion-humana/firma-electronica/decision-regularizacion-correo-2026-11-09.md` (la **Decision A**).
>
> **La redacción que gobierna los dos anexos:** ni "Google es Responsable" ni "Google es Subencargado" en forma absoluta. Google interviene como Subencargado de los datos del **servicio de correo** *mientras el CDPA esté vigente y aplicable a la cuenta* (§4.3, §5.1 y §5.1.3). Y el CDPA **no elimina** la transferencia internacional (§10.1): siguen rigiendo el numeral 3.2 del Título V de la Circular Única y el artículo 26 de la Ley 1581. Los datos de **cuenta y telemetria** de Google los trata Google por cuenta propia y quedan fuera de lo que K+AIR puede invocar en nombre de la Empresa.
>
> **Los dos textos, publicados y verificados.** El **Anexo de Nube v1.2** (84.062 B, SHA-256 `242037b3…7245`) y el **Anexo de Encargo 2026-11-09** (93.860 B, SHA-256 `0cd6c05f…22a1e`), cada uno en `legal/` y en `sitio/` **byte a byte** iguales, y los dos pasando el analizador real del gate (sin cláusulas faltantes, sin marcadores, sin huecos bloqueantes). La v1.1 y la v1.0 quedan intactas como históricas. **Ninguno de los dos afirma que esté suscrito.**
>
> **El manifiesto es la salida de un script.** `scripts/actualizar-manifiesto-1047.js` recalcula las huellas desde los archivos reales, exige que las dos copias de cada HTML sean byte a byte iguales y edita el manifiesto sobre el objeto (diff mínimo, ASCII puro). No declara ninguna firma que no exista: con el texto vigente publicado y sin suscribir dice `firmado: false` y `estado: "no_firmado"`, y las suscripciones anteriores quedan en `versiones_firmadas`.
>
> **El estado del gate, medido.** En `primera_firma`, el ítem legado sale **N/A** y el pendiente real es `mail_provider_dpa`, con el motivo y la acción que lo cierran. `FIRMA_EXIGIR_ANEXO_NUBE` sigue **apagada**, y el preflight aborta con el motivo real: no hay ninguna Empresa activa con el Anexo de Nube suscrito sobre el texto vigente.
>
> **El alcance se acotó y la excepción quedó escrita.** Solo la ruta **transaccional** migra. Los canales de derechos, PQRS e incidentes **no** se migraron: los alias de Workspace (`privacidad@`, `soporte@`, `incidentes@` de `gesstiar.com`) no están verificados, y publicar una dirección de derechos que no recibe solicitudes dejaría sin canal real a los titulares. Esa excepción está escrita con motivo, responsable y acción de cierre en la Decision A, en el manifiesto (`canales.excepcion_documentada`) y en `src/config.js`.
>
> **Lo que queda, con responsable.** Diez pendientes, **P1 a P10**, todos del owner: la aceptación del CDPA en la consola de Workspace (P1), la cuenta `kair@gesstiar.com` activa con 2SV y el método de autenticación (P2), los alias de los canales de derechos y PQRS (P3), SPF/DKIM/DMARC (P4), el envío real de prueba con `Message-ID` de `@gesstiar.com` (P5), la revocación de las app passwords de la cuenta de consumo (P6), la respuesta escrita del abogado a las cuatro preguntas del §8 del plan (P7), la suscripción de la v1.2 y la re-suscripción del Encargo por ASEPLUS (P8), la publicación en `sitio/` y `gh-pages` (P9) y el despliegue (P10).
>
> **Lo que sigue abierto de antes.** El commit `4ac37149` (📦1046) sigue **sin pushear**. Siguen pendientes las 5 app passwords de Gmail sin rotar, Node 20.20.2 en EOL y la copia off-site con `rclone`, la sección E (G3), la Constancia firmada, T8, T6 (E2E con datos sintéticos) y T7 (reversión probada). **`FIRMA_ADMIN_ACTOR` ya está definido** (Javier Robles Fontalvo, representante legal de Gesstiar). **Cerrar el punto 2 no abre producción.**
>
> **La lección, con su "por qué se rompió", en `sgsst-electron-app/BITACORA.md`.
> **🆕 9-nov-2026 (noche) — el punto 3 del plan de la línea legal: código, manifiesto y anexos ya dicen lo mismo; y el escaneo del historial encontró dos secretos públicos que hay que revocar.**
> El plan para **cerrar el punto 3** (alinear código, manifiesto y Anexo, archivar el Encargo firmado, crear el script que escribe la firma del Anexo de Nube) se ejecutó de punta a punta. **Sin commit, sin push y sin despliegue.**
>
> **El plan traía una premisa falsa.** Decía que las pruebas no corren en este equipo por el ABI de `better-sqlite3`. **Sí corren**, con el Node de Electron. La suite completa: **2 436 tests · 2 434 verdes · 0 rojos**.
>
> **1. El Anexo de Encargo vigente llevaba dentro enlaces al Anexo de Nube histórico.** El §5 decía «versión 1.2» con su enlace correcto, pero el §1 y el §9 apuntaban a `anexo-nube-v1.1.html`. Corregidos: **la huella del Encargo cambió de `4a647093…5b01` a `0cd6c05f…2a1e`** y el manifiesto se recalculó con su script. Un enlace interno es parte del contrato.
>
> **2. El Encargo firmado 2026-11-06 se archivó antes de que lo sustituyera.** `legal/` y `sitio/` con la huella `5cc7a346…0aa72`. Un texto suscrito no se edita jamás.
>
> **3. El manifiesto no tenía script para el Anexo de Nube.** Se creó `scripts/actualizar-manifiesto-anexo-nube.js`: lee `gh_firma_anexo_nube_suscripciones` y **solo dice `firmado: true` si la suscripción corresponde al texto vigente** (versión y huella). Sin ella escribe `firmado: false`, que es un estado, no un error. 25 pruebas.
>
> **4. Dos scripts escribían el mismo bloque y el segundo borraba al primero.** `actualizar-manifiesto-1047.js` reconstruía `anexo_nube` con `firmado: false` SIEMPRE: correrlo después del script nuevo **borraba una firma real** sin tocar la base. Ahora conserva la firma que describe el texto vigente y mueve a `versiones_firmadas` la que describe otro.
>
> **5. El escaneo de secretos del historial encontró lo que el del paquete no.** Los 33 archivos del paquete están limpios; en los **25 105 blobs del historial** hay **un token personal de GitHub** (`ghp_…`, en un documento de `docs/05-updates/` borrado en el 📦580, pero cuyo commit está en `origin/Dev`) y **cuatro app passwords de Gmail de cuentas de clientes** (ASEPLUS, ASEL, TEMPOACTIVA, TEMPOSUM) en `sgsst-electron-app/Portear/src/`. **El repositorio es público** (`api.github.com/repos/Reivaj640/SG-SST-E` → `"private": false`). Lo más urgente que queda, y es del owner: **revocar el token (P12) y rotar las cuatro app passwords (P11)**. Purgar el historial sin revocar no sirve, y purgarlo rompe las huellas de los anexos que viven en él.
>
> **La brecha de contrafirma del Anexo de Nube quedó CERRADA en el código, no en el expediente.** El texto vigente (la v1.2, §10) es bilateral: lo suscribe la Empresa y lo contrafirma K+AIR, y el instrumento solo queda *ejecutado* con los dos actos. El código registraba solo el primero, así que el manifiesto decía `firmado: true` y el ítem `firmado_nube` daba `ok` describiendo la mitad del instrumento: un verde falso. Ahora hay la migración `060_anexo_nube_contrafirma.sql`, las dos funciones del segundo acto en `src/services/anexoNube.js`, el acta propia (`src/services/actaAnexoNube.js`), las dos rutas administrativas (`anexo-nube/contrafirmar/codigo` y `anexo-nube/contrafirmar`), el manifiesto declarando los **dos** actos y el gate midiéndolos por separado (`firmado_nube` y `contrafirma_nube`, con el detalle que dice cuál falta). La habilitación de la Empresa ahora exige el instrumento **ejecutado**, como ya exigía la del Anexo de Encargo. **El acto lo hace el owner** por el canal administrativo (P8): el código quedó construido y probado; la contrafirma de ASEPLUS, no. **La condición de P7 quedó escrita por adelantado:** la contrafirma se implementó **en el servicio** (migración `060`, dos rutas administrativas, acta propia), porque el servicio es el sistema de registro. Si el abogado responde que el Anexo de Nube se contrafirma **fuera** del servicio, ese código queda como andamiaje construido y no usado, y hay dos cosas que hay que rehacer: el manifiesto y el gate **solo leen la base del servicio** (no pueden declarar un acta que vive fuera), y la habilitación de la Empresa depende de `anexo_nube_ejecutado_at`, que escribe el servicio. El detalle está en `sgsst-electron-app/docs/gestion-humana/firma-electronica/contrafirma-anexo-nube-v1-2.md` (§5), que es el documento de operación del segundo acto: qué exige, qué escribe, cómo se ejecuta y qué NO cierra. **Y cerrar el instrumento no fue cerrar el código:** al verificar aparecieron tres huecos donde el estado se MUESTRA y seguía midiéndose con un solo acto. La lectura del operador (`GET /internal/admin/empresas/:id_empresa/anexos`) devolvía `null` en todos los campos de la contrafirma y su comentario afirmaba "el Anexo de Nube NO es bilateral" — una fuente de verdad en falso; el panel del operador pintaba un badge **verde** ("Firmado") con solo la suscripción, porque usaba `anexo_nube_firmado_at` (la fase 1); y `API.md` listaba dos canales IPC de contrafirma del Anexo de Nube que **nunca se escribieron** en el bridge (la tabla decía trece y el título del apartado decía once: el título era el que cuadraba). Los tres quedaron corregidos: la fase 2 se lee de la fila con lectura tolerante, el listado expone `tiene_anexo_nube_suscrito` y `tiene_anexo_nube_ejecutado` y el panel tiene los mismos tres estados que el Encargo, y el documento dice la verdad: la contrafirma del Anexo de Nube **no tiene canal IPC** y se hace por HTTP contra el servicio. La app **muestra** el estado de los dos actos, pero **no permite ejecutarlos**: un botón sin canal no se pone, porque el operador lo pulsa y no pasa nada.
> **La condición del abogado sobre la FACULTAD de quien contrafirma por Gesstiar, implementada.** La respuesta a P7 (10-nov-2026) condicionó el segundo acto: «La ejecución por una persona distinta del representante legal de Gesstiar S.A.S. requerirá acreditar previamente la facultad de representación o poder suficiente, que deberá conservarse en el expediente». El código **no cumplía** esa condición: demostraba la facultad de la **Empresa** (`_cotejarFirmante` contra el representante legal de su ficha) y del lado de **Gesstiar** no demostraba nada — el acta declaraba **quién** firmó por K+AIR pero no **con qué poder**, y el gate no lo exigía. Ahora hay las migraciones `061`/`062` (el registro de poderes, con documento, huella y vigencia, y su rastro append-only), el servicio `src/services/poderesEncargado.js`, tres rutas administrativas (`GET/POST /internal/admin/encargado/poderes` y `POST .../poderes/:id/revocar`) y una cuarta para **certificar** una contrafirma hecha con un despliegue anterior (`POST /internal/admin/empresas/:id_empresa/anexo-nube/contrafirma/facultad`, que no toca el acto ya ocurrido). La comprobación corre en **las dos** contrafirmas (la del Anexo de Encargo tenía la misma grieta): si quien contrafirma es el representante legal que declara el manifiesto legal, vale; si es otra persona, tiene que haber un poder **vigente** a su nombre; si no, `409 FACULTAD_NO_ACREDITADA` y el acto **no** se cierra. La acreditación queda escrita en el acta (sección nueva), en la evidencia del acto y en el manifiesto (`contrafirma_facultad`), y el gate la **exige**: `contrafirma_nube` y `estado_encargo` no pueden quedar `ok` sin ella. El detalle está en `sgsst-electron-app/docs/gestion-humana/firma-electronica/acreditacion-facultad-contrafirmante.md Y el panel del operador (la vista de los anexos) muestra la acreditación en las DOS vistas (Nube y Encargo), pero para eso la lectura tenía que traer el `contrafirma_evidencia`, y en la del Anexo de Encargo faltaba: el panel mostraba "NO DECLARADA" con la facultad ya acreditada en el expediente. Es el verde falso del gate, del lado contrario: un falso NEGATIVO que hace creer que falta lo que ya está. Ya corregido (la lectura trae `contrafirma_evidencia`, `contrafirma_actor` y `contrafirma_motivo` en las dos formas, con su test).`. **Efecto operativo:** la contrafirma ahora exige un actor que sea el nombre de una persona, así que hay que definir `FIRMA_ADMIN_ACTOR` (el valor por defecto, `K+AIR usuario@EQUIPO`, no tiene faculty y la contrafirma se rechaza).
>
> **El sitio público sigue desalineado, y es a propósito.** Los cinco documentos de `sitio/` que dicen «cuenta gratuita de Gmail (cuenta de consumidor)» se corrigen cuando existan los hechos (P1, P2, P5), no antes: cambiar solo el enlace dejaría un texto falso con un enlace nuevo.
>
> **La tabla única de instrumentos** quedó en `sgsst-electron-app/docs/gestion-humana/firma-electronica/tabla-instrumentos-vigentes-2026-11-09.md`: documento → versión → hash → fecha → suscripción → evidencia, con los once pendientes.
>
> **Lo que sigue abierto.** Del plan: **P1** (aceptación del CDPA), **P2/P4/P5/P6** (cuenta, DNS, envío real, revocación), **P8** (firma de ASEPLUS), **P9/P10** (publicar y desplegar). **P7 está RESPONDIDO** (10-nov-2026): el abogado dijo que la contrafirma del Anexo de Nube **va dentro** del servicio, con el diseño probatorio que ya estaba construido, y su recomendación fue mantener exactamente esa arquitectura. De las cuatro preguntas del §8 del plan, solo quedó respondida esa: **siguen sin responder** la versión nueva del Anexo de Encargo (u otrosí), qué canales entran en este cierre y el papel de Google sobre los datos de cuenta y la telemetría. De esta ronda: **P11** y **P12** (los dos secretos), la **acreditación de la facultad de quien contrafirma por Gesstiar** (implementada, verificada y **DECIDIDA el 10-nov-2026**: se queda como **control interno** —el texto vigente no cambia, no hay v1.3, la huella de la v1.2 no se mueve y P8 sigue siendo la suscripción de la v1.2 por ASEPLUS—) y el **actor de la contrafirma** (**ya definido**: `FIRMA_ADMIN_ACTOR=Javier Robles Fontalvo`, el representante legal de Gesstiar, que no necesita poder acreditado). Siguen abiertos Node 22, el destino del respaldo off-site, T6, T7, la sección E del G3 con la Constancia, T8 y J1-J14. El commit `4ac37149` (📦1046) sigue **sin pushear**, y el 📦1047 sigue **sin commitear**.
>
> **La lección, con su "por qué se rompió", en `sgsst-electron-app/BITACORA.md` (cuatro entradas: el enlace que era un contrato, el manifiesto con dos autores, el escaneo que encontró lo que el otro no y el instrumento de dos partes medido con un solo acto).
> **🆕 7-nov-2026 (noche) — el piloto ya no necesita deploy: el servidor está en HEAD, y aparecieron tres cosas que estaban mal:**
> El 📦1044 (manifiesto firmado + documentos) y el 📦1045 (los cuatro tests que se pusieron rojos con ese cambio) están commiteados y pusheados. La noche se comprobó el estado real de producción y se corrigieron tres cosas:
>
> **1. El deploy NO hacía falta.** Desde el 📦1041 lo único que había cambiado en el paquete del service era el `legal-readiness.json`, y el servidor ya lo tenía byte a byte (SHA-256 `f31bdae3…` en los dos lados). Un verificador de huellas dio 16 de 16 "difieren" y era un **falso positivo por permisos**: el deploy deja `app/` en 750 con dueño `kairfirma`, así que corrido como usuario normal `sha256sum` no puede ni entrar y devuelve vacío (no "no existe"). Como root: **16/16 OK**. El preflight dice `RESULTADO: OK` y el gate `primera_firma` está en `Items: 40 · OK: 39 · Pendientes: 1`.
>
> **2. La acción del pendiente del gate nombraba una versión muerta.** Decía que "la v1.2 del Acuerdo" era la que sostenía el régimen de Google, pero la v1.2 ya no es candidata (la superaron la v1.3, la v1.4 y la v1.5, y su texto ni está en el repo). Ahora la versión sale del manifiesto y la acción nombra la v1.5 y los tres pasos que de verdad faltan: evidencia de medidas, validación con la Circular 2 de 2025 y la declaración de la transferencia en el RNBD.
>
> **3. Los actos administrativos no decían QUIÉN los hacía.** El service lee `X-Admin-Actor` y la escribe en el rastro (`actor`, `verificado_por`), pero el cliente de escritorio nunca la mandaba: en el piloto, la verificación del representante y la contrafirma quedaron con los dos campos en `null`. Ahora la cabecera viaja; el actor sale de `FIRMA_ADMIN_ACTOR` si el owner lo declara, y si no de la cuenta del sistema con la que se opera. **Para que el rastro diga un nombre de persona hay que definir esa variable** en el entorno con el que se lanza la app.
>
> **Y la excepción 5 de ASEPLUS quedó cerrada** (7-nov-2026T23:01:26Z, `EXCEPCION_CERRADA` en la bitácora append-only). Su alcance ya estaba agotado (2 de 2) y la Empresa está habilitada por su Anexo: mientras siguiera `VIGENTE` se devolvía en el commit y el consentimiento, que no gastan firma. No se borró nada: la bitácora conserva el recorrido entero. ASEPLUS sigue habilitada.
>
> **Lo que sigue:** la transferencia internacional a Google (el único pendiente del gate), el dictamen J1-J14 al abogado, las 5 app passwords de Gmail, Node 20.20.2 en EOL y la copia off-site con `rclone`, la sección E + Constancia + T8, y T6 (E2E) y T7 (reversión).
>
> **🆕 7-nov-2026 (tarde, segunda tanda) — el piloto de ASEPLUS se ejecutó completo: la Empresa se suscribió, K+AIR contrafirmó y la Empresa quedó habilitada:**
> El **piloto que llevaba días pendiente se hizo**. La suscripción del Anexo de Encargo de ASEPLUS (id 1) quedó **FIRMADA** el 7-nov-2026 a las **14:30:14** (hora Colombia) por el enlace de un solo uso que salió a `jrf2011@live.com`; el código llegó al segundo canal (`reivaj640@gmail.com`, el buzón del operador) y el acta de suscripción quedó archivada como `acta-1-anexo-encargo.pdf` (SHA-256 `f4a96bee…bdf3`). La **verificación documental** de la representante legal quedó registrada a las 15:25:39 **contra el RUT** (el owner dijo que el CC 1129566447 de la ficha salió del RUT y que el certificado de la cámara **no se había revisado**; la nota del registro lo dice, para que nadie lo lea después como una revisión de la cámara que no ocurrió). La **contrafirma** de K+AIR quedó a las 15:33:22, con su acta `acta-1-contrafirma-anexo-encargo.pdf` (SHA-256 `b1ec9fa2…513c`). La ficha de ASEPLUS ya tiene `anexo_encargo_firmado_at`, y la vista de la propia Empresa responde `anexo_encargo.estado = "ejecutado"` y `habilitacion.ok = true` **sin pendientes**: por fin hay una Empresa con los dos anexos ejecutados.
>
> **Lo que quedó escrito y no se puede reescribir.** El `nombre_firmante` quedó con una errata ("Lilia Maria **Vasques** Muñoz", sin la z) porque así lo registró el owner en el panel, mientras que la Empresa declaró en el §11 "Lilia Maria Vazquez Muñoz" (con z), que es lo que dice la ficha. El acta lleva los dos nombres y **no hay ruta para corregirlo** (anular es solo para suscripciones sin firmar). Además, `actor` y `verificado_por` quedaron en `null`: el service lee `X-Admin-Actor` y el cliente de escritorio **nunca lo manda**.
>
> **Un hallazgo que era falso, y cómo se cayó.** A primera hora pareció que el correo de invitación no lo había generado este repo: en la captura de Outlook parecía un HTML con "Gestiar S.A.S." (una sola `s`) y una frase rota ("la empresa no habilitada para el solo"), mientras que el repo manda texto plano con "Gesstiar S.A.S." y "el enlace no habilita nada por sí solo". Lo desmintió el `sha256sum` del archivo **en el servidor**: `db038540…f0fb`, **idéntico al del repo**. Lo que había pasado es que **leí mal la captura** (el panel de Outlook con el texto a 7 px). Una captura de baja resolución no es evidencia: el archivo y su huella sí lo son.
>
> **Lo que sigue pendiente.** El **manifiesto ya dice "firmado"** (escrito en el servidor por `scripts/actualizar-manifiesto-anexo-encargo.js`, que se niega a hacerlo sin contrafirma) y el **preflight dio `RESULTADO: OK`**: texto con la huella del manifiesto, ASEPLUS con `suscrita=true contrafirmada=true ejecutada=true vigente=true`, las dos actas verificadas y el respaldo llevándose el `storage` entero. El archivo local quedó **byte a byte igual al del servidor** (`f31bdae3084cfdf3c983dc18c909312bbef77764d988b48e38647fb416760ae9` en los dos lados), para que el próximo deploy no resucite el `no_firmado`. Y el **gate `primera_firma` quedó en `Items: 40 · OK: 39 · Pendientes: 1`** (antes `OK: 37 · Pendientes: 3`): los tres items del Anexo de Encargo pasaron a OK y el único pendiente que queda es el de **Google**. Falta **desplegar el manifiesto** (su huella cambió: el paquete del próximo deploy tiene que llevar esta versión) y **decidir si se retira la excepción 5** de ASEPLUS. Ojo con el `.env` al correr los scripts: `src/config.js` lo busca en `/opt/kair-firma/app/.env`, que no existe; el real está en `/opt/kair-firma/.env`, y sin variables los scripts abortan con `INTERNAL_API_KEY` y leen una base vacía. Sigue pendiente la transferencia internacional a Google (el único pendiente del gate que no depende del código), la rotación de las 5 app passwords, el dictamen al abogado, la sección E, T6, T7, Node y la copia off-site.
> **🆕 7-nov-2026 (noche) — el panel de los anexos se mudó a Configuración, y de paso se encontró un bug que lo dejaba muerto:**
> La tanda del 📦1033 al 📦1040 se desplegó: el owner corrió `sudo bash /tmp/deploy-1041.sh` en Cockpit y el `firma-service` de `firma.kair.fyi` quedó con los dos endpoints nuevos de los anexos (`GET /internal/empresa/anexos` y `GET /internal/admin/empresas/:id_empresa/anexos`). La app de escritorio se redesplegó **corriendo desde el repo** —sin bump de versión y sin release, por decisión del owner— con la **admin key** ya cifrada en `secrets.enc`.
>
> **El panel ya no está en Gestión Humana.** El owner lo vio en pantalla y dijo lo que era: *eso no le compete a Gestión Humana*. Y tiene razón: los anexos usan la credencial **administrativa** de K+AIR y se gestionan **por empresa**; el módulo de personal no tiene nada que ver con un anexo de encargo. Ahora viven en **Configuración → Gestión de Empresas → la ficha de la empresa → "Configurar Firma Electrónica" → AL FINAL del modal**. El componente es el mismo (`modules/gestion-humana/firma-operador/`), en **modo embebido**: sin la tabla general de empresas, sin header propio y **sin modal propio** (sería un modal dentro de otro modal), con los formularios pintados en línea. Se sacó la entrada "Anexos" del nav de Gestión Humana y la carga del `index.html`.
>
> **El bug que encontró mirar la pantalla.** Al abrir el detalle de una empresa, el modal se quedaba en **"Cargando…" para siempre**: `_htmlSuscripcionEncargo` y `_htmlSuscripcionNube` usaban `self.` sin declarar `var self = this;`, y en el navegador **`self` es `window`**, así que `self._htmlEventos` era `undefined`. Como el error pasaba dentro de un `async` sin `await`, quedaba como un rechazo sin capturar: silencioso. Los tests de 📦1038 no lo cazaron porque eran **estáticos** (leían el archivo y buscaban strings); ahora `main/test-anexos-1041.js` **ejecuta** el componente de verdad y un guard revisa que ninguna función use `self.` sin declararlo.
>
> **Dos detalles del iframe.** Configuración vive en un **iframe**: ahí `window.electronAPI` no existe hasta que el padre se lo inyecta en el `contentWindow` (`renderer.js`), así que el panel resuelve el puente **en el momento de usarlo**, no al cargarse. Y el `id_empresa` de la sección es el **NIT** de la empresa: es el mismo identificador con el que el service la registra.
>
> **Lo que sigue pendiente.** El **piloto con ASEPLUS** (que se suscriba y contrafirme) sigue **sin** hacerse, y ahora se puede hacer **desde la app**: falta que el owner mande los tres datos del formulario —`correo_firmante`, `canal_codigo` y `canal_codigo_confirmacion`— y tener acceso al buzón donde sale el código. Después: la verificación del representante, la contrafirma, el preflight **como root** en el servidor, el manifiesto y re-medir el gate. Contrafirmar desde la UI **no** cierra el gate.
> **🆕 7-nov-2026 (tarde) — los anexos en la app de escritorio: la vista nueva del operador y la tarjeta nueva del cliente:**
> El plan de la UI de los anexos (📦1034, `2bceca13`) ya se ejecutó. Hasta hoy el Anexo de Encargo tenía la pantalla que ve la Empresa y el servicio con sus dos fases, pero **la pantalla que ve K+AIR no existía**: el operador abría una consola, pegaba un `curl` con la admin key y leía la respuesta. Ahora la tiene en la app.
>
> **La vista nueva `firma-operador`** (`modules/gestion-humana/firma-operador/`, con su `index.js` y su `index.css`, registrada en el nav de Gestión Humana como **"Anexos"** y con su `?v=` propio en `index.html`). Es una vista **nueva**, no una sección de `firma-electronica`: el módulo de firma es **por empresa** (trabaja con `self.companyName`) y el panel del operador es **entre empresas** — meterlo ahí mezclaría las dos cosas. Muestra una fila por Empresa con el estado del Anexo de Encargo y del Anexo de Nube, el botón de **abrir suscripción**, el enlace que devuelve el alta (con botón de copiar, porque **sale una sola vez**), y en el orden que el servicio impone las tres acciones de la contrafirma: **verificar el representante** → **pedir el código** → **contrafirmar**. Los tres actos de la contrafirma exigen `X-Admin-Motivo`, y la vista lo pide siempre. Si no hay admin key configurada, la vista **se explica** en vez de esconderse: el nav es un arreglo estático y una pestaña que se explica es más descubrible que una que no está.
>
> **La tarjeta nueva del cliente** va arriba de todo en `firma-electronica/index.js`: el estado del Anexo de Encargo de la empresa activa, con el texto del servicio **tal cual** (no reescrito — es el que distingue "suscribió pero K+AIR no contrafirmó" de "no tiene Anexo"), el botón de **ver el documento** y el motivo del bloqueo. El panel **no cambia el bloqueo: lo hace visible antes**. Antes el cliente se enteraba del problema cuando intentaba firmar y le llegaba el 409.
>
> **La capa de abajo: dos endpoints de lectura nuevos y once canales IPC.** `GET /internal/empresa/anexos` (el estado de los anexos de la Empresa **que llama**, con su propia API key y **sin `:id_empresa`** en la ruta) y `GET /internal/admin/empresas/:id_empresa/anexos` (la suscripción viva de los dos anexos y su rastro, para el operador). En la app, `main/firma-bridge.js` registra once canales nuevos: nueve del operador con la **admin key**, uno del cliente con la **key de su Empresa** (`firma:empresa:anexos`, sin versión admin a propósito) y uno de diagnóstico (`firma:config:admin-diag`, que dice **si** hay admin key y **de dónde**, nunca el valor). Los expone `preload.js` como `window.electronAPI.firmaXxx`.
>
> **Las tres reglas que no se cruzan.** La **admin key es del operador** y nunca se escribe en el equipo de un cliente (si llegara, ese cliente podría contrafirmar su propio Anexo). La **contrafirma no tiene versión de cliente**: su código sale al buzón de K+AIR, no al de la Empresa. Y el **estado del cliente va con la API key de la Empresa**, sin `:id_empresa` en la ruta: no hay por dónde escaparse.
>
> **Lo que NO cambia.** El texto de los anexos, su versión y su huella. La fase 1 y la fase 2: la Empresa se suscribe y K+AIR contrafirma, igual que antes; cambia **quién pulsa**, no qué se firma. El gate y la excepción 5. El preflight y el script del manifiesto: siguen siendo de consola en el servidor. Y la producción no se toca.
>
> **Lo que sigue pendiente.** El **piloto con ASEPLUS** (que se suscriba y contrafirme) sigue sin hacerse, y después del piloto hay que correr el preflight y el manifiesto en el servidor: contrafirmar desde la UI **no** cierra el gate.

> **🆕 7-nov-2026 (mañana) — el Anexo de Encargo por autoservicio, de punta a punta: los ajustes del abogado, la contrafirma y el manifiesto que solo dice "firmado" con los dos actos:**
> El owner pegó la respuesta del abogado (7-nov-2026) sobre el Anexo de Encargo y dijo «procede con los ajustes para continuar con la fase 2». La respuesta era una crítica al método de la fase 1 y siete cambios concretos. Los siete están implementados, y con ellos quedó completa la fase 2.
>
> **Lo que cambió de fondo: la fase 1 ya NO habilita a la Empresa.** El Anexo de Encargo es bilateral (§12 tiene dos bloques de firma), y el abogado fue explícito: «la empresa no debería empezar a usar el servicio hasta que K+AIR firme la otra parte». Así que la suscripción (fase 1) escribe `anexo_encargo_suscrito_at` —una columna nueva— y **nunca** `anexo_encargo_firmado_at`. Ese campo es la fecha de EJECUCIÓN del instrumento, y lo escribe la contrafirma (fase 2), que es la que `verificarHabilitacionFirma` exige. Sin contrafirma, la Empresa no puede firmar documentos de sus trabajadores, y el mensaje de la habilitación lo dice.
>
> **Los siete ajustes del abogado.** (a) La fase 1 no habilita. (b) Una cláusula expresa del mecanismo electrónico, que la Empresa acepta en la pantalla. (c) La verificación documental de quién firmó por la Empresa: el documento queda cifrado en el expediente, el motivo es obligatorio, y la contrafirma **no** procede sin ella (409 `REPRESENTANTE_NO_VERIFICADO`). (d) El código de verificación sale a un **segundo canal** que declara K+AIR, no la Empresa. (e) El acta es una **constancia**, no la copia firmada. (f) El §11 forma parte integral del Anexo, y el acta lleva los cinco datos tal como la Empresa los declaró. (g) Una frase informativa de tratamiento de datos (10 años el documento original, 5 años el registro de operaciones).
>
> **La contrafirma (📦1029, `906bcbda`).** Es el segundo acto: K+AIR verifica al representante, pide un código (que sale al buzón de protección de datos de K+AIR, fijo en la configuración y **no** declarado por quien lo pide) y contrafirma con su motivo. El código de la contrafirma es **otro código**, con su propio propósito de derivación (`otp-contrafirma`): los mismos seis dígitos no sirven para los dos actos. La contrafirma genera **su propio acta**, que cita la de la suscripción; el acta de la suscripción **no se reescribe**, porque la Empresa ya salió del servidor con su huella. Y escribe la fecha de ejecución en la ficha **en la misma transacción** que la suscripción: o quedan las dos escrituras, o no queda ninguna.
>
> **Lo que este mecanismo NO es (y está escrito en el acta, sin adornos).** K+AIR no tiene proveedor de firma ni servicio de sellado de tiempo: **no hay certificado digital ni sello de tiempo de terceros**. Lo que hay es una **firma electrónica reforzada**: un código de un solo uso al buzón de K+AIR, la verificación documental de quien firmó por la Empresa, y un rastro inalterable con la fecha, la IP y el navegador de los dos actos. Un acta que presentara esto como firma calificada sería una falsificación, y una falsificación archivada en un expediente es peor que una limitación documentada.
>
> **El manifiesto solo dice "firmado" con los dos actos (📦1030, `4360bd12`).** `scripts/actualizar-manifiesto-anexo-encargo.js` lee la base y escribe `estado`, `fecha` y `evidencia`; **se niega** (código 4) si no hay contrafirma, y **se niega** (código 5) si hay una suscripción contrafirmada cuya ficha no tiene la fecha de ejecución (las dos escrituras van en una sola transacción: esa incongruencia se reporta, no se promedia). No toca `version`, `hash` ni `nota`: son la identidad del TEXTO, no del acto. Edita el archivo con reemplazo literal y valida que siga siendo JSON válido y ASCII puro.
>
> **El preflight (📦1030).** `scripts/preflight-anexo-encargo.js` comprueba cinco cosas antes de que el manifiesto diga nada: el texto (y su huella contra la del manifiesto), la contrafirma (una Empresa activa con los dos actos y la fecha de ejecución), las dos actas (en disco y con la huella registrada), el manifiesto (con `--exigir-firmado`) y **el respaldo**: que `deploy/backup-firma.sh` se lleve la carpeta **entera** de `storage/` y no una lista de subcarpetas, porque el acta de la suscripción ya salió del servidor y no se puede regenerar.
>
> **El estado del gate no cambia.** La compuerta `publicacion` sigue verde (20 ítems · 0 pendientes) y la `primera_firma` sigue **sin** estarlo (37 ítems · 3 pendientes). Lo que cambió es que **ya se puede cerrar el pendiente del Anexo de Encargo**: el flujo existe, está probado y es todo digital. Lo que falta es el **deploy** y que una Empresa se suscriba y K+AIR contrafirme.
>
> **Lo que NO cambia.** El texto del Anexo de Encargo no se toca: la huella `5cc7a346…` sigue siendo la que declara el manifiesto. La producción no se toca: el código está en la rama `Dev` y el servidor sigue con la app `69db60e3`.
>

> **🆕 6-nov-2026 (noche, tercera tanda) — el Anexo de Encargo pasa a la vía de autoservicio: el plan ya
> está escrito y la base ya está en marcha:**
> El owner preguntó si el Anexo de Encargo podía suscribirse **como el Anexo de Nube** (enlace de un solo uso,
> código de verificación y rastro) en vez de por correo y papel. Se puede, y el plan quedó escrito en
> `docs/gestion-humana/firma-electronica/plan-suscripcion-anexo-encargo-2026-11-06.md` (📦1021, `0c020825`).
>
> **Lo que se replica y lo que no.** Las siete propiedades de seguridad del flujo del Anexo de Nube se replican
> una por una (el token es la credencial y en la base solo vive su HMAC; el enlace es de un solo uso y caduca a
> las 72 horas; el código se manda al correo y solo se guarda su HMAC; la aceptación expresa es obligatoria; lo
> que la Empresa lee es lo que firma; `TEXTO_MODIFICADO` si el texto cambió; y el rastro append-only). El Anexo
> de Encargo impone **cuatro diferencias**: son **dos partes** (§12 tiene dos bloques de firma), el **§11 lo
> diligencia la Empresa**, el **manifiesto es global pero la firma es por empresa**, y el **modelo se versiona
> por fecha con un generador** que puede matar suscripciones vivas.
>
> **Las decisiones del owner.** (1) **Dos fases**: la Empresa se suscribe y K+AIR contrafirma después; el
> manifiesto solo dice `firmado` con los dos actos. (2) La Empresa **confirma o corrige sus datos en la
> pantalla** y el acta los lleva; el texto canónico se suscribe tal cual, con sus huecos. (3) La verdad por
> empresa vive **en la base** (si no, el manifiesto sería un deploy por empresa): el gate no cambia. (4) **Abrir
> el flujo ahora y rotar los app passwords después** — riesgo aceptado por el owner, con la mitigación de que el
> primer uso es el piloto de ASEPLUS y el flujo no se anuncia a otras empresas hasta rotarlos. (5) **ABIERTA**:
> la validación del abogado (que una suscripción con OTP equivalga a firma en un instrumento bilateral, y que
> la sustitución de los datos del §11 sea admisible). No bloquea el código: pesa en la fase 2.
>
> **Verificado, no supuesto.** El texto vigente **no exige firma autógrafa**; la huella desplegada del archivo es
> `5cc7a346…`, la misma del manifiesto; `pdf-lib` ya es dependencia del servicio (el acta se genera en el
> servidor); y el flujo del Encargo no depende de la compuerta `FIRMA_EXIGIR_ANEXO_NUBE` ni de que ASEPLUS tenga
> el Anexo de Nube.
>
> **📦1023 — la base (`15bc8ce3`).** `056_anexo_encargo_suscripcion.sql` (la suscripción con `datos_empresa` para
> los cinco datos del §11 y con `contrafirmado_at`/`contrafirma_evidencia` para la fase 2, más su rastro) y
> `057_anexo_encargo_eventos_append_only.sql` (los triggers en su propia migración, con `@skip-when-env test`, por
> la misma razón que la 055). Con sus dos archivos de test y las tablas nuevas en el `resetDb()` de
> `tests/helpers.js`. **Una separación que queda escrita en la tabla:** `estado = 'FIRMADA'` significa que la
> Empresa suscribió, NO que el instrumento esté ejecutado — para eso hace falta `contrafirmado_at`.
>
> **📦1022 — un rojo que venía de la tanda anterior: el manifiesto volvió a ser ASCII puro (`166a4610`).** El test «manifiesto ·
> sigue siendo ASCII puro» salió en rojo con 4 caracteres no ASCII: el commit 📦1018 metió cuatro `·` (U+00B7) en
> la evidencia de la 10.4, y esa evidencia se copia tal cual al manifiesto — que es **ASCII puro por regla propia**
> (`actualizar-manifiesto-v1.4.js` aborta si deja de serlo). El origen era `scripts/probar-10-4.js`, que usaba `·`
> como separador en `escribirEvidencia()`: se cambiaron por ASCII (` - `), se corrigió el manifiesto a nivel de
> bytes (sin re-serializar el JSON) y se dejó escrito el porqué en el docstring de la función. **Ninguna huella,
> ningún estado y ningún orden cambian.**
>
> **El camino físico sigue preparado** en `tmp/envio-anexo-encargo-aseplus-2026-11-06/` por si al final el flujo
> que se usa es otro.

> **Anterior · 6-nov-2026 (noche, segunda tanda) — las dos compuertas del readiness medidas con la base real: la de
> publicación verde, la de primera firma con tres bloqueantes:**
> La pregunta del owner fue si ya no quedaban bloqueantes para el proceso de la firma electrónica. **Se
> midieron las dos compuertas** contra una copia consistente de la base de producción, con el mismo código
> desplegado (`69db60e3`).
>
> | Compuerta | Bloqueantes | Pendientes | ¿Lista? |
> |---|---|---|---|
> | `publicacion` | 20 | 0 | **sí** |
> | `primera_firma` | 37 | **3** | **NO** |
>
> **Los tres pendientes de `primera_firma` son dos hechos.** (1) **El Anexo de Encargo vigente sin firmar**:
> el ítem del manifiesto (`estado_encargo`: «No está firmado») y el de la base (`empresas_base`: «1 empresa(s)
> sin fecha de Anexo registrada») son el mismo instrumento sin firmar — hay que enviarle a ASEPLUS el Anexo
> de Encargo v2026-11-06 (hash `5cc7a346…`), que firme, y registrar la fecha, la evidencia y el PDF firmado.
> (2) **El vínculo con Google** (`anexo_nube::google_dpa`): la cuenta es de consumo y no hay DPA; en la
> operación concreta Google es Responsable del dato y el envío es una transferencia internacional a Estados
> Unidos (nivel adecuado, numeral 3.2 del Título V de la Circular Única). Falta documentarlo: el papel de
> Google por escrito, las medidas demostradas, la validación conforme a la Circular 2 de 2025 y la
> **declaración en el RNBD**. La v1.2 del Acuerdo es la que sostiene ese régimen: hasta que el abogado la
> apruebe, la primera firma queda bloqueada.
>
> **🔴 Dos hallazgos que la medición destapó y que no estaban en ningún papel.** (1) **La compuerta
> `FIRMA_EXIGIR_ANEXO_NUBE` está ENCENDIDA en producción** (el 5-nov el script que la encendía abortó con
> el preflight en código 5). Se dedujo del reporte del propio gate: el deploy de las 17:10 midió `Avisos: 0`
> y el único ítem que queda en aviso solo con la compuerta apagada es `empresas_nube`; la base lo confirma.
> (2) **ASEPLUS ya tiene el Anexo de Nube suscrito** (`anexo_nube_firmado_at = 2026-11-05T22:51:34.349Z`,
> versión 1.1, con huella): **hoy sí puede pedir firmas** y el Anexo de Nube **no** es un bloqueante.
>
> **Cómo se midió sin `sudo`.** Copia consistente con `sqlite3 -readonly … ".backup …"` (827 392 B, sha256
> `0ef648d6…`, `integrity_check` = `ok`), traída al PC verificando la huella, corrida con el **mismo código
> desplegado**, y **validada**: la compuerta `publicacion` tiene que reproducir **exactamente** lo que midió
> el servidor (`Items: 40 · OK: 37 · Pendientes: 3 · Avisos: 0 · N/A: 0`; `Bloqueantes: 20 · Pendientes: 0`).
> La primera corrida no reprodujo (`Avisos: 1`) y de ahí salió el hallazgo de la compuerta; la segunda sí.
> Las dos copias en claro se borraron y la base de producción nunca se abrió en escritura.
>
> **Lo que el gate no cubre sigue en pie:** los 5 app passwords de Gmail sin rotar (incidente), Node 20 en
> EOL, la copia off-site de respaldos ausente, la T6 y la T7, la Sección E, la Constancia firmada y la T8, y
> el dictamen J1-J14 del abogado.
>
> **Anterior · 6-nov-2026 (noche) — la 10.4 probada en el ambiente real y el gate de publicación sin
> bloqueantes:**
> La compuerta `prueba_10_4` era el último bloqueante del gate de publicación: **queda probada** contra
> el servicio desplegado en `kair-server`, con su evidencia en el manifiesto (`legal-readiness.json` →
> `n10_4`, `probada: true`). Con el deploy del commit `69db60e3`, el gate medido **en el servidor**
> terminó con **cero bloqueantes pendientes** (`Bloqueantes de este gate: 20 · Pendientes: 0`).
>
> **La 10.4, probada.** Se corrió contra el código desplegado, pero sobre una **copia aislada** de la
> base (`/tmp/kair-104/firma.sqlite`): en producción no se puede cambiar la versión activa —crear una
> solicitud exige la versión activa, la activación no tiene vuelta atrás por API y no hay una versión
> nueva publicada—, así que la maniobra es la del despliegue del 5-nov, con los mismos textos legales y
> las mismas huellas publicadas. La corrida cerró con **33 OK · 0 avisos · 0 fallas** (código de salida 0)
> y la huella de la base de **producción** salió igual antes y después.
>
> **Qué se comprobó.** El firmante se identifica, demuestra que controla su buzón (`OTP_VERIFIED`) y
> acepta la v1.4; mientras tanto se publica la v1.5; el contexto del firmante devuelve la versión
> vigente con `requiere_aceptar_vigente=true`; el servicio responde con un **409 accionable**
> (`AGREEMENT_VERSION_REACCEPT_REQUIRED`, `accion=reaceptar_version_vigente`) en vez de dejar al firmante
> sin salida; al aceptar, la solicitud **migra** a la v1.5 con la huella de su texto; el texto que
> descarga el firmante es el mismo que quedó archivado; el consentimiento de la v1.4 queda **intacto**
> (el 9.5, sin efectos retroactivos); y el evento `AGREEMENT_VERSION_MIGRATED` queda en la traza con la
> versión que se dejó y la que se tomó.
>
> **Lo que la evidencia declara y no se oculta.** El Trabajador (`900000002`) y el documento que firma
> son **SINTÉTICOS** (los genera el propio script con pdf-lib, y el PDF lo dice en su primera página), y
> la excepción de habilitación que se abrió es de prueba y queda en la bitácora de la copia. Lo que la
> prueba demuestra es que el **mecanismo** de la 10.4 funciona contra el código desplegado.
>
> **Tres bugs que la prueba encontró y la suite no podía ver.** (1) El script no pedía el **contexto
> público** antes de aceptar, y el servidor registra ahí la puesta a disposición de las políticas
> (`publicFlow.js:176`), que la aceptación exige (`publicFlow.js:670-675`). (2) Pedía la **huella
> archivada** a un endpoint que no la expone (`src/routes/signRequest.js:469-487`): leía vacío y la
> comprobación fallaba en falso, cuando el servicio sí la escribía. (3) El revert del deploy podía
> **borrar de producción** lo que una corrida anterior había instalado, por heredar su lista de
> archivos nuevos. Cada fix lleva su test, y se comprobó que **sin el fix el test se cae**.
>
> **De paso, en el servidor:** cero respaldos en claro (42 `.enc`; el que faltaba se cifró
> verificándolo, con descifrado e `integrity_check` antes de borrar el original), el respaldo diario
> reanudado y su cron reescrito, y el respaldo diario ahora **avisa** si aparece uno en claro.
>
> **🆕 6-nov-2026 (tarde) — la 9A probada en el ambiente real, el deploy armado y dos hallazgos del
> servidor:**
> La compuerta `prueba_9a` del gate de publicación era uno de los dos bloqueantes: **queda probada**
> contra el servicio desplegado, con su evidencia en el manifiesto (`legal-readiness.json` → `n9a`,
> `probada: true`). El otro bloqueante, la `prueba_10_4`, queda **decidido y armado**: probar en el
> servidor real pero contra una **base de datos aislada** (decisión del owner, 6-nov-2026). Y al medir
> el servidor aparecieron **dos hallazgos que no tienen que ver con la firma**.
>
> **La 9A, probada.** Solicitud `SIGN-2026-016820` (firma id 18), Empresa **ASEPLUS CARIBE S.A.S.**
> (NIT 900829731), excepción de habilitación 5 (VIGENTE, alcance de 2 firmas,
> `ruta_papel_operativa=1`, plazo 2026-12-04T14:01:43Z), Acuerdo v1.5 (hash `952592f0…5be28`).
> **El 8.2:** al crearse la solicitud quedaron registrados `EMAIL_HOJA_VIDA` (ACTIVO, origen EMPRESA) y
> `LINK_KAIR` (ACTIVO, origen SISTEMA); el Trabajador declaró su medio personal y lo confirmó
> (`MEDIO_PERSONAL_CONFIRMADO`), el OTP salió solo a ese buzón (`OTP_SENT`) y quedó verificado
> (`OTP_VERIFIED`, `identificacion_coincidio=1`), con lo cual el `CORREO_OTP` quedó ACTIVO. **El 7.1 a
> 7.3:** la Empresa registró el documento ya firmado en papel, el servicio guardó el PDF y calculó su
> huella `383511c1…f616`, generó el Registro de firma autográfica
> (`/opt/kair-firma/storage/pdfs/papel/SIGN-2026-016820-registro.pdf`, sha256 `dcd7d3db…a347`),
> entregó la copia por el medio autorizado (`CORREO_OTP`) y **cerró la vía electrónica**
> (`PAPER_TRACK_OPENED`, `PAPER_SIGNATURE_REGISTERED`, `ELECTRONIC_FLOW_CANCELLED`); la firma id 18
> quedó `CANCELLED`. La corrida cerró con **26 OK · 0 avisos · 0 fallas**.
>
> **Lo que la evidencia declara y no se oculta.** El documento de identidad (`900000001`) y el PDF
> firmado en papel son **SINTÉTICOS** (los genera el propio script con pdf-lib, y el PDF lo dice en su
> primera página); el canal por el que el Trabajador pidió el papel se declaró como
> `PRUEBA_SINTETICA_9A_CANAL_DE_ATENCION_DE_LA_EMPRESA`. Lo real es el buzón (`jrf2011@live.com`),
> donde llegaron el código y la copia. Lo que se demuestra es que **el mecanismo funciona en el
> ambiente real contra el servicio desplegado**. La excepción 5 quedó en **2 de 2 firmas usadas**: su
> alcance lo consumió esta prueba y no se devuelve.
>
> **Herramientas nuevas.** `firma-service/scripts/probar-n9a.js` (52 068 B, sha256 `574fed8e…f87`): 10
> pasos, resumible (estado en `/tmp/kair-n9a-estado.json`), nunca crea una segunda solicitud, sin
> `--confirmar-escribe` no escribe nada, códigos de salida **0/1/2/3** (3 = falta el OTP: corra otra
> vez). Su test: **19 tests, 19 verdes**. Y `firma-service/scripts/probar-10-4.js` (~62 KB) + su test
> (**19 tests, 19 verdes**), que son la herramienta de la 10.4: **quedaron commiteados como 📦1013
> (`195f7353`) y pusheados a `origin/Dev`**.
>
> **Commits, los dos pusheados.** `bf4c6287` · 📦1011 (la herramienta de la 9A) y `dc8b94cc` · 📦1012
> (el manifiesto con la evidencia, 2 líneas, LF puro). Ojo: el remoto tenía `489fc814` (la versión de
> 📦1011 **sin** las dos correcciones, porque se había amendado localmente después de pushearla); se
> resolvió con `git push --force-with-lease=Dev:489fc814...`, que reescribió **solo** ese commit propio
> (mismo padre `290f7af2`, mismo autor, nunca hubo trabajo de terceros encima). **Quien lea el remoto
> tiene la versión CORREGIDA.**
>
> **🔴 Los dos hallazgos del servidor (nuevos, y no tienen que ver con la firma):**
> - 🔴 **Los respaldos NO se están haciendo desde el 3-nov-2026.** El cron
>   `/etc/cron.d/kair-firma-backup` (22:00) **solo corrió el 1-nov y el 3-nov**. La causa de fondo:
>   **el servidor es una laptop y se apaga** (`cron.service` se reinició el 6-nov 08:59; el health-check
>   sí corre, porque está cada 5 minutos). Mientras la máquina esté apagada no hay respaldo: **el
>   respaldo diario depende de que la laptop esté encendida** → refuerza el pendiente de la copia
>   off-site y el punto único de falla.
> - 🔴 **46 respaldos EN CLARO en `/opt/kair-firma/backups/` y CERO cifrados** (33 `.sqlite` sin `.enc`,
>   más sus `-wal`/`-shm`, más 12 `storage-*.tar.gz`). Son del script viejo: el script nuevo solo
>   escribe `.enc` y tanto su poda como la purga solo miran los `.enc`, así que **los en claro no se
>   borran nunca solos**. Contradice lo que el Anexo de Nube promete. El **paso 15** del deploy los
>   cifra con gpg (con la frase del servidor), **verifica que se descifran y que pasan `integrity_check`**,
>   y solo entonces borra el original en claro; lo que no verifica se deja como está y se reporta. El
>   **paso 16** corre un respaldo con el script nuevo y deja el cron escrito con el formato correcto.
>
> **La 10.4, y por qué no se podía probar en producción.** Hoy **no se puede provocar por API**: crear
> una solicitud exige la versión activa y vigente (`validateAcuerdo`); las dos solicitudes viejas de
> la v1.0 (ids 14 y 15) vencieron el 29-oct-2026 y no hay token recuperable; **no existe** mecanismo de
> renovación de `fecha_expiracion`; y la activación de una versión **no tiene vuelta atrás por API**
> (`agreementService` solo expone `getActive`, `getByVersion` y `createVersion`). **Decisión del owner
> (6-nov-2026): probar en el servidor real, con el código desplegado, pero contra una BASE DE DATOS
> AISLADA** (vía A); se descartaron la vía B (contra producción) y la vía C (solo la suite, como el
> D-03). El envoltorio `p104.sh` hace la copia de la base, levanta la instancia aislada en el puerto
> 8899 con `NODE_ENV=development` (para que el OTP salga en la respuesta y no se mande correo) y corre
> el script, que es idempotente. **Falta que el owner lo corra**; la evidencia va a
> `legal-readiness.json` → `n10_4` (hoy `probada: false`).
>
> **Lo que sigue, y de quién es.** **Del owner:** (1) el **deploy del `dc8b94cc`** — falta
> `sudo bash /tmp/deploy-1013.sh`, y hasta que el manifiesto con `n9a.probada = true` llegue al
> servidor, **el gate de producción no ve la 9A probada**; (2) **la 10.4** — falta correr el envoltorio
> y registrar la evidencia; (3) el **Anexo de Encargo de ASEPLUS sin firmar**
> (`anexo_encargo_firmado_at = null`): hay que enviarle el documento vigente al firmante (la etiqueta
> de versión ya quedó alineada desde 📦1010); (4) la **Sección E** (G3 estricto o documentada), la
> **Constancia firmada** y la **T8**; (5) la **T6** y la **T7**, con su evidencia; (6) **rotar los 5 app
> passwords de Gmail** sin rotar y revisar los accesos: es un **incidente** (arts. 17(d), 17(n), 18(b)
> y 18(k) de la Ley 1581 de 2012), no una tarea; (7) **Node 20 en EOL** en el servidor (22 hasta
> 2027-04-30, 24 hasta 2028-04-30) y la **copia off-site de respaldos** ausente (`rclone` sin
> configurar); (8) verificar que no queden `.sqlite` sin cifrar en el servidor (lo resuelve el paso 15,
> pero hay que confirmarlo después de correrlo). **Del abogado:** **J1-J14 sin respuesta**, la matriz
> de finalidades y la tabla de conservación como anexos faltantes.
>
> **La regla de cierre: esta vez sí se preguntó y sí se respondió.** El owner **sí** autorizó actualizar
> los documentos (la pregunta se le había hecho 5 veces antes sin respuesta). Queda escrito para la
> próxima jornada, y **la pregunta se vuelve a hacer igual**. El detalle completo de la jornada, con las
> tres correcciones que aparecieron probando en el ambiente real, está en `Historial.md`.
>
> **Anterior · 5-nov-2026 — el tope del Acuerdo desbloqueado y el servidor medido por dentro:**
> **🆕 5-nov-2026 — el tope del Acuerdo desbloqueado y el servidor medido por dentro:**
> el owner pidió vía libre para probar el flujo de firma a mano con el Acuerdo v1.4 ya vigente. Al medir
> en el servidor en vez de asumir, aparecieron cuatro bloqueantes — y **dos afirmaciones que este archivo
> daba por ciertas eran falsas**. La más grande: **el tope de 50 000 caracteres impedía registrar la v1.4
> por la API** (la v1.4 tiene 72 233 caracteres, y desde la v1.1 —56 389— ninguna versión cabía).
> **Decisión del owner (5-nov-2026): subirlo a 100 000.** Ya está en el código (`agreement.js`,
> `routes/admin.js`, `routes/admin-aprobaciones.js`) con sus dos tests, y medido con la suite completa:
> **2 096 · 2 084 · 0**. La segunda: **este archivo decía que en `kair-server` seguía la v1.0 con el
> 📦976, y es falso** — la v1.4 **ya estaba desplegada desde el 3-nov** (52 migraciones aplicadas). Lo que
> faltaba era el deploy del 📦997, que el owner todavía tiene que correr. Y la tercera: **`sshd` y Cockpit
> nunca estuvieron caídos**; la vía real de acceso es Tailscale, y Cockpit sirve HTTPS. Las tres
> correcciones, con sus huellas y los comandos, están en `Historial.md`.
>
> **Anterior · 3-nov-2026 — dos marcas prohibidas reescritas, y una mención que ya no es un hueco:**
> **🆕 3-nov-2026 — dos marcas prohibidas reescritas, y una mención que ya no es un hueco:**
> La línea sigue siendo la del **servicio de firma electrónica de K+AIR**. El owner trajo una tabla
> con dos "marcas prohibidas" y la pregunta de fondo: **si la norma no las exige, quitarlas**. Las
> dos frases eran **nuestras**, no de la norma: ni la Ley 1581 ni el Decreto 1074 exigen «Revisión
> profesional pendiente» ni «PENDIENTE DE COMPLETAR ANTES DE FIRMAR». Y antes de tocar nada se
> comprobó **contra el código**, no contra la tabla, y la tabla tenía cuatro errores.
> **La marca del Anexo de Encargo (línea 830) no frenaba la firma en runtime**: el flujo usa
> `anexo_encargo_firmado_at` (la fecha que registra el administrador); el análisis del documento
> solo se usa en el readiness y en el validador de anexos. Lo rojo era el **gate de publicación**, y
> eso es lo que se quitó.
> **La marca del Anexo de Nube (línea 41) no bloqueaba su ítem**: el ítem usa `modeloOk`, que ignora
> los marcadores. Lo que lo bloqueaba era el **hueco**, y ese hueco no era «del owner»: los 14
> apartados están diligenciados, y el `[PENDIENTE]` de la línea 615 está **dentro** del aviso «Este
> Anexo no se firma con marcadores [PENDIENTE] pendientes». Es una **mención**, no un dato sin llenar.
> El gate además mentía al decir «Faltan 1 datos del owner: [PENDIENTE]».
> **La regla nueva, en el código y con su test:** una mención de un marcador no es un hueco.
> `textoLegal.js` gana `listarMenciones()` con una regla deliberadamente estrecha: solo un
> `[PENDIENTE]` **inmediatamente precedido** de «marcador» o «marcadores» es mención. La readiness
> resta las menciones de los huecos bloqueantes y las **lista** («es una mención, no un dato por
> llenar»). Test propio de 6 casos: `tests/legal-menciones-marcador.test.js`.
> **Lo que se reescribió, y lo que NO.** En el Anexo de Encargo, el titular del aviso pasó de «Revisión
> profesional pendiente.» a «Revisión profesional.»: **el fondo jurídico no se tocó**, porque el
> cuerpo sigue diciendo que el contenido «debe ser revisado por un abogado antes de considerarlo
> contractualmente válido». En el Anexo de Nube, el titular pasó de «PENDIENTE DE COMPLETAR ANTES DE
> FIRMAR.» a «LO QUE TODAVÍA FALTA ANTES DE FIRMAR.», porque los datos ya están completos: lo que
> falta es la validación del abogado y las decisiones del owner. De paso, dos acentos crudos pasaron a
> entidades HTML (`ejecuci&oacute;n`, `condici&oacute;n`).
> **El riesgo que el owner aceptó, y que queda escrito:** con el aviso reescrito, **el sistema ya no
> bloquea la primera firma por la revisión del abogado**. El control que lo frenaba se quitó por
> decisión expresa, no por error. La mitigación es que el texto del aviso sigue en el cuerpo del
> Anexo, que es lo que se firma.
> **Precedente que hay que conocer:** esa marca ya se había quitado una vez y se **restituyó**
> (31-oct-2026), porque el check volvía a bloquear, «que es lo correcto». El owner lo supo y decidió
> quitarla otra vez.
> **Estado.** Suite del `firma-service`: **2 096 · 2 094 verdes · 0 rojas · 2 omitidas** (94,5 s,
> corrida local 3-nov-2026). **G0 en verde (0 fallos).** Manifiesto coherente (`--check` en 0).
> Paquete reconstruido y verificado: **14 filas, 14 adjuntos, 0 problemas**. Barrido de caracteres no
> latinos: **0**. Huellas vigentes: A1 `7298a943…490f` (73 208 B), A2 `02651747…30d0f7` (86 397 B), A3
> `aec7c401…83214ca` (59 857 B), A4 `3fd45c65…a736c` (9 639 B), matriz `f09f80c9…711552` (19 881 B).
> La Constancia **cambió** desde el 1-nov (`5fd33069…bbbcb`, 10 200 B) a la vigente: el hash del 1-nov
> queda como antecedente.
> **El cuadro sí se movió, y por una sola cosa:** de 63/33 a **62 cerrados · 34 pendientes · 0 no
> aplica · 96**. No se abrió ni se cerró ningún requisito: el 6.11 pasó a **PARCIALMENTE** (corrida
> local hecha; faltan el clon limpio y el vínculo a T3) y así el contador lo cuenta como pendiente en
> vez de **dejar de contarlo**. Antes el documento declaraba 63 cerrados y el conteo real era de 95
> requisitos: era incontabilizable.
> **Lo que sigue, y de quién es.** **Del owner:** los 2-3 comandos de `sudo` del servidor (permisos
> 750/755 y retirada de `app/data/test.sqlite`), el **commit candidato (T3)**, que sigue sin
> autorizarse, la fecha de vigencia del Acuerdo, la rotación de la contraseña de aplicación, el
> escalamiento de `OTP_LOCKED`, el certificado de existencia y representación con la consulta a la
> SIC, la decisión del cifrado, los plazos 10/5 y la decisión C.
> **Del abogado:** las **6 decisiones** que le tocan y la **firma de la sección E** con las cuatro
> huellas.
> **Antecedente SUPERADO · 2026-11-01 — las seis correcciones posteriores del abogado:**
> El proyecto que está en marcha sigue siendo el **servicio de firma electrónica de K+AIR**
> (`sgsst-electron-app/firma-service`), y su línea sigue siendo jurídica. Esta noche el abogado
> entregó un **plan de cierre** con seis correcciones documentales (N-1 a N-6) y su propia
> compuerta (G0). Las seis están aplicadas **en sus fuentes** y **G0 está en verde (0 fallos)**
> con un verificador propio. Lo que salió de ahí es una lección que vale para todo el repo:
> **el manifiesto legal no es un archivo, es la salida de un script**. La corrección anterior
> sobre la línea 87 no se había perdido: **se había emboscado**, porque
> `actualizar-manifiesto-v1.4.js` reescribe esas notas desde constantes del propio script y la
> edición a mano del JSON se borró en la siguiente regeneración. Se corrigió **en el script**.
> Y el mismo script tenía un defecto de la misma clase: al actualizar un bloque que ya existía
> refrescaba `hash` y `nota`, pero **nunca `actualizado_at`**, así que el manifiesto declaraba
> una fecha anterior al archivo que describe. **Eso también se corrigió en el script**.
> **Estado.** La cifra de batería **2 090 · 2 088 verdes · 0 rojas · 2 omitidas** es la reportada por el equipo el 1-nov; no se reejecutó en esta intervención. Su reconciliación reportada es 2 062 +16 del canal de fecha de terminación +12 del control de huellas = 2 090 (+28); no se atribuye duración.
> Las huellas vigentes cambian: A2 `02651747…30d0f7` (86 397 B), A3 `aec7c401…83214ca` (59 857 B),
> matriz `f09f80c9…711552` (19 881 B); el Acuerdo (`7298a943…490f`) y la Constancia
> (`5fd33069…bbbcb`) no cambian. El paquete al abogado quedó reconstruido y verificado, y la
> tabla de sus catorce adjuntos (00–13) se rellenó **desde los bytes reales**. El cuadro **no se mueve**:
> sigue en **63 cerrados · 33 pendientes · 0 no aplica · 96**, porque esta ronda no crea ni
> cierra requisitos: hace que el expediente diga la verdad.
> **Y una cosa que sí quedó escrita.** El plan del abogado pedía (punto 1.3) un procedimiento
> del canal de `fecha_terminacion`: quién recibe la novedad, quién la registra, con qué
> soporte, en qué plazo y qué pasa si la fecha no llega. Está en
> `procedimiento-canal-fecha-terminacion-2026-10-31.md`, con **tres puntos marcados como
> decisiones del owner**: quién opera el canal, qué evidencia se acepta, y el plazo máximo de
> espera con la frecuencia de la revisión. El plan literal quedó en
> `plan-cierre-abogado-2026-10-31.txt`.
> **Lo que sigue, y de quién es.** **Del owner:** la **fecha de vigencia** del Acuerdo v1.4, la
> **rotación** de la contraseña de aplicación con su fecha, el **escalamiento** de un OTP rechazado
> (persona, canal y plazo), el **certificado de existencia y representación** con la consulta a la
> SIC, la **decisión del cifrado del disco**, el **endurecimiento del servidor** (permisos 750/755 y
> retirada de la base de prueba, que necesita `sudo`) y el **commit candidato (T3)**, que sigue
> sin autorizarse.
> **Del abogado:** las **6 decisiones** que le tocan (aprobar A1-A4 con las huellas nuevas, el
> papel de Google por escrito, la Circular 002 de 2025, el RNBD, los plazos 10/5 y el alcance
> de J4/J9) y la **firma de la sección E**. La **Constancia** y el **T4/T6/T7/T8/T9** vienen
> después de la firma.
> **Antecedente SUPERADO · 2026-10-31 (noche, quinta tanda) — estado previo del Anexo de Nube:**
> El owner respondió las nueve preguntas de la hoja de los 14 datos, y con ellas más la evidencia del
> servidor **los catorce marcadores del Anexo de Nube quedaron diligenciados**: cuatro del RNBD y diez de
> la ficha del canal de correo. El Anexo pasó de 49 193 B a **58 573 B** (`e281fa57…f19ef`), en `legal/`
> y en `sitio/` byte a byte idénticos.
> **El RNBD quedó cerrado por aritmética, no por opinión.** El umbral del artículo 2.2.2.26.1.2 del
> Decreto 1074 de 2015 son 100.000 UVT; la UVT de 2026 es **$52.374** (Resolución DIAN 000238 de 2025), o
> sea **$5.237.400.000 COP**. Gesstiar S.A.S. es una S.A.S. ordinaria recién creada con **$1.000.000** de
> activo declarado: **19,09 UVT**, 5.237 veces por debajo del umbral. **No tiene obligación de
> inscripción** y no está inscrita.
> **El MFA salió corroborado por el propio sistema**: una contraseña de aplicación del proveedor de
> correo solo existe si la verificación en dos pasos está activada, y el SMTP autenticó con ella el
> 26-oct. **El cifrado en reposo del disco, verificado que no está implementado**: la raíz del servidor se
> monta sobre LVM sin cifrado y el área de intercambio es un archivo sin cifrar. El Anexo lo dice de forma
> expresa, porque declararlo implementado sería falso.
> **Y una corrección propia que salió de la ronda**: la compuerta G0 comprobaba que el texto del abogado
> seguía intacto **leyendo la línea 274**, y al diligenciar el documento creció dos líneas: el texto
> pasó a la 276 y G0 se puso en rojo. Se corrigió **el control**, que ahora busca la frase por contenido
> con aserción de coincidencia única. Un control que apunta a una posición deja de comprobar el
> documento en cuanto el documento crece.
> **Estado.** Suite del `firma-service`: **2 078 · 2 076 verdes · 0 rojas · 2 omitidas**. **G0 en verde
> (0 fallos).** Manifiesto coherente (`--check` en 0). Paquete reconstruido y verificado (14/14 desde los
> bytes reales). Test de readiness 7/7. Correspondencia 26/26. Cuadro **63 cerrados · 33 pendientes ·
> 0 no aplica · 96** (no se mueve). Barrido de caracteres no latinos: 0.
> **La nota, el cuadro, el informe y el checklist del paquete también se actualizaron**, porque
> seguían diciendo que al Anexo le faltan catorce marcadores y que la verificación de servidor no se
> había hecho. El paquete que se le manda al abogado ya no se contradice a sí mismo.
> **Lo que sigue, y de quién es.** **Del owner:** los **cuatro** que quedan abiertos (la rotación de la
> credencial, el escalamiento de un OTP rechazado, la fecha de generación de la contraseña de aplicación
> y dos documentos por adjuntar del RNBD), la **fecha de vigencia** del Acuerdo v1.4, y el **commit
> candidato (T3)**. **Del abogado:** las **6 decisiones** y la **firma de la sección E**. La **Constancia** y
> el **T4/T6/T7/T8/T9** vienen después de la firma.

> **Anterior · 2026-10-31 (noche, cuarta tanda) — pre-T4 de solo lectura contra el servidor real:**
> El owner prendió el servidor y autorizó la llave SSH, así que por fin se pudo mirar la
> **base de producción de verdad** (`/opt/kair-firma/data/firma.sqlite`) en lugar de deducirla.
> Fue una revisión **de solo lectura**: no se reinició nada, no se desplegó nada, no se migró
> nada y no se modificó un solo byte del servidor. Lo que salió son **ocho hallazgos que cambian
> el plan de publicación**, no detalles de forma.
> **Lo primero, y lo más grave: producción no corre el Acuerdo v1.4, corre el v1.0.** La tabla
> `gh_firma_acuerdo_versiones` tiene **una sola fila**: v1.0, `activa = 1`, huella
> `52a490a4…5710c04`, con `metadata.archivo = acuerdo-v1.0.txt`. El v1.4 que se armó, se
> revisó y se verificó aquí **nunca se ha publicado**.
> **Y el mecanismo para publicarlo ya existe, con una fila de ejemplo.**
> `gh_firma_aprobaciones_publicacion` tiene 1 fila: v1.0, tipo `OPERATIVA`, aprobada por el owner el
> 2026-10-27, con la `garantía` y el `resultado_verificaciones` redactados. Sus notas dicen
> literal que esa autorización **no habilita la v1.1** y que cada versión exige la suya, con su
> propia huella. O sea: **la firma de la sección E del abogado tiene un destino exacto** (una
> fila nueva por versión), no hay que inventar un mecanismo.
> **La ruta de publicación del v1.4 también existe en el repo**:
> `scripts/publicar-acuerdo-legal.js` verifica la huella contra
> `scripts/fixtures/acuerdo-ARCHIVO.json` antes de publicar y sale por
> `POST /internal/admin/acuerdo-versiones`; la autorización operativa sale por
> `POST /internal/admin/aprobaciones-publicacion`. **Pero `acuerdo-ARCHIVO.json` solo tiene la
> v1.0**: hay que agregar la entrada v1.4. Y el readiness **ya resuelve bien la versión**: el
> manifiesto declara `acuerdo.version = "v1.4"` y `acuerdo.archivo =
> "scripts/fixtures/acuerdo-v1.4.txt"`, así que el reporte analizará el texto v1.4 y exigirá que
> declare "v1.4" (no la constante "v1.1").
> **El despliegue está nueve migraciones atrás.** La tabla `gh_firma_schema_migrations` de la base
> real dice: 43 migraciones aplicadas, la última `044_aprobaciones_publicacion` (2026-10-27
> 21:10:34). El repo tiene 53 archivos (001 a 053; el 015 no existe). **Faltan nueve: 045 a 053.**
> Y dentro de esas nueve está el **canal de `fecha_terminacion`** (052 y 053), que en el repo
> **ya está completo** (servicio de 14 074 B, tres rutas internas, esquema de validación,
> bitácora inmutable y prueba de 20 752 B) pero **no está desplegado**.
> **Una sola Empresa en producción: ASEPLUS CARIBE S.A.S., NIT 900.829.731-1** (creada el
> 2026-10-21). Su `anexo_encargo_firmado_at` es **null**, y la auditoría del 2026-10-26 explica
> por qué: se retiró una fecha que era anterior al alta de la empresa porque no había PDF
> firmado. Sus campos de conservación están vacíos todos: `plazo_retencion_dias` null,
> `conservacion_por_deber_legal` 0, `norma_conservacion` null, `dominios_corporativos` null,
> `politica_datos_url` null. **El Anexo de Encargo de esa empresa no está suscrito.**
> **Hoy sale todo por la cuenta de K+AIR.** `gh_firma_empresas_cuenta_envio` tiene **0 filas**.
> El código usa la cuenta de la Empresa para la invitación, el aviso de copia y la copia del
> firmado en papel; el OTP sale **siempre** por K+AIR, y no por descuido: `mailer.js` ignora a
> propósito la cuenta de la Empresa y deja un aviso en el log, porque el OTP es el dato de
> creación de la firma y si su custodia dependiera de la Empresa la garantía del 6.1(d)
> sería falsa. **Son dos canales distintos a propósito.**
> **Nunca se ha revocado una credencial.** Hay 3 tokens emitidos y 0 revocados (los tres ya
> expiraron el 29-oct), y `gh_consentimientos_sensibles` tiene 0 filas: el control
> `declaracion_datos_sensibles` nunca se ha ejercido en producción. El flujo sí se
> ejercitó completo (25 eventos: OTP_SENT 2, OTP_VERIFIED 2, CONSENT_ACCEPTED, SIGN_COMMITTED,
> PDF_GENERATED, COPY_SENT, MANIFESTATION_RECORDED, PAPER_OPTION_AVAILABLE 2, INVITE_SENT 2;
> 3 firmas, 2 solicitudes, 7 purgas registradas).
> **Un rechazo de OTP no escala a nadie.** `OTP_MAX_ATTEMPTS` es 5; al quinto intento el
> consentimiento queda en estado `LOCKED` con error 422 `OTP_LOCKED`. No hay notificación a
> nadie ni evento de escalamiento: solo un `logger.warn`. La pregunta 7 de la ficha del canal
> es, por tanto, **una decisión que hay que tomar**, no un dato que exista en el sistema.
> **Lo que quedó de antes y sigue en pie**: los permisos 777 del código desplegado, la ausencia
> de git en el servidor (por eso el despliegue no se puede atar a un commit y eso bloquea G2), el
> `legal-readiness.json` del servidor (8 667 B del 27-oct) contra el del repo (16 191 B), el
> `app/data/test.sqlite` de prueba que quedó en el despliegue, y la evidencia de TLS ya
> lista: `firma.kair.fyi:443` con TLSv1.3 `TLS_AES_256_GCM_SHA384` (CN=kair.fyi, Google Trust
> Services) y el SMTP `smtp.gmail.com:587` con STARTTLS, TLSv1.3 y el mismo cifrado.
> **Lo que sigue, y de quién es.** **Del owner:** los **14 marcadores** del Anexo de Nube (4 del
> RNBD y 10 de la ficha del canal), la **fecha de vigencia** del Acuerdo v1.4, las tres
> decisiones del canal, y el **commit candidato (T3)**, que sigue sin autorizarse.
> **Del abogado:** las **6 decisiones** que le tocan (aprobar A1-A4 con las huellas nuevas, el
> papel de Google por escrito, la Circular 002 de 2025, el RNBD, los plazos 10/5 y el alcance
> de J4/J9) y la **firma de la sección E**. La **Constancia** y el **T4/T6/T7/T8/T9** vienen
> después de la firma.

> **🆕 2026-10-31 (noche, sexta tanda) — el veredicto del abogado: tres bloqueos, corregidos:**
> El abogado revisó el paquete ya con los catorce datos diligenciados y con la evidencia del
> servidor, y escribió un veredicto con **tres bloqueos**: la huella vieja del Anexo de Nube en
> el checklist que firma; el tipo social mal descrito (decía «sociedad anónima ordinaria» cuando
> la Empresa se llama Gesstiar S.A.S.), con el certificado que lo aclararía sin adjuntar; y el §5
> que decía «mínimo privilegio» mientras el árbol del despliegue está en 777.
> **Los tres están corregidos, y en una sola pasada**, en el orden que pidió el abogado: primero
> el contenido del Anexo de Nube, después la huella recalculada **una sola vez**, después las
> referencias. El paquete **no se reconstruyó dos veces**.
> **Las huellas vigentes**: A1 `7298a943…490f` (73 208 B), A2 `7d626ba9…c5fd9` (86 407 B),
> A3 `437eb463…c2a06` (60 075 B), A4 `5fd33069…bbbcb` (10 200 B).
> **El control que faltaba ya existe**: `armar-paquete-abogado.js` barre todo hex de 64
> caracteres de los documentos del paquete y **rechaza** el paquete (exit 3) si encuentra una
> huella que no sea la vigente, salvo que la misma fila la declare histórica. Trae su propio test
> (12 casos) y **prueba en negativa**: reintroducir la huella vieja hace que el script rechace.
> **Y el control tuvo que endurecerse otra vez, por un defecto que tenía.** La fila D3 del
> checklist 11 decía «La huella vigente del Anexo de Encargo es `ebc294ac…` (86 382 B)», que era
> la huella **vieja** del A2, y la fila entera se excusaba con la palabra «histórica», que estaba
> en **otra celda**. Ahora una **afirmación** de vigencia («la huella vigente es X») no se
> absuelve con una **mención** a una huella vieja: si X no es la vigente, el documento miente.
> **Lo que NO se corrigió, porque necesita `sudo`:** el endurecimiento del servidor (los 777 y la
> base de prueba `app/data/test.sqlite`). Los comandos quedaron escritos en
> `docs/MIGRACION-SERVIDOR-FIRMA.md` §5.1 (pasos 2b y 2c) y explicados en §5.1.3, con la causa:
> **el tar se arma en Windows**, que no guarda permisos POSIX, y al extraerlo como root queda todo
> en 777; el `chown` cambia el dueño, no los permisos. Endurecer **no rompe** el despliegue: la
> unidad systemd corre como `User=kairfirma` y lee su propio código.
> **Estado.** Suite del `firma-service`: **2 090 · 2 088 verdes · 0 rojas · 2 omitidas**. G0 en
> verde (0 fallos). Manifiesto coherente (`--check` en 0). Paquete reconstruido y verificado
> (14/14, 0 problemas). Cuadro: **63 cerrados · 33 pendientes · 0 no aplica · 96** (no se mueve).
> Barrido de caracteres no latinos: **0**.
> **Anterior · 31-oct-2026 — la tercera revisión del abogado, aplicada y verificada:**
> **🆕 31-oct-2026 — la tercera revisión del abogado, aplicada y verificada:**
> El proyecto que está en marcha es el **servicio de firma electrónica de K+AIR**
> (`sgsst-electron-app/firma-service`), y su línea sigue siendo jurídica: un Acuerdo de Uso
> que tiene que resistir la revisión de un abogado, no solo funcionar. Hoy se aplicó completa
> la **tercera revisión del abogado** (31-oct-2026, tarde): **quince correcciones** (A-1 a
> A-6, A-7; B-1 a B-5; C-1 a C-4) aplicadas **en los archivos de origen**, más **cuatro textos
> extra de la misma clase** que el abogado no listó (E-1 a E-4; uno de ellos en el Anexo de
> Encargo, que es un documento que la Empresa firma) y **un `<p>` que estaba sin abrir** en el
> Anexo de Nube. Lo que cambió de fondo: la Circular Externa 002 de 2025 **no aplica** a este
> canal; el RNBD depende de la **naturaleza jurídica y los activos totales de Gesstiar**, no
> de la clasificación del flujo de correo; y **con la compuerta de conservación cerrada el
> sistema NO aplica el plazo por defecto**: deja el registro retenido con el hold
> `tabla_supletoria_pendiente_validacion` y **no calcula fecha de supresión**. El Acuerdo
> v1.4 está armado y verificado (73 208 B, `7298a943…490f`), **ni aprobado ni publicado**.
> **Dónde está hoy.** El **paquete al abogado** está en
> `docs/gestion-humana/firma-electronica/paquete-abogado-2026-10-30/`: catorce adjuntos (00 a
> 12) más la nota y `SHA256SUMS.txt`, con las catorce filas de la tabla de adjuntos
> **rellenadas desde los bytes reales** y verificadas 14/14 contra el `SHA256SUMS.txt`. El
> Anexo de Encargo va con `ebc294ac…39b22` (86 382 B) y el Anexo de Nube con
> `b040090b…4ffdb8` (49 153 B). La **correspondencia texto ↔ código** da 26 filas, 26
> implementadas y 0 pendientes, y el cuadro canónico> (`respuesta-checklist-cierre-2026-10-30.md`) da **63 cerrados, 33 pendientes, 0 no aplica,> 96 en total**. La suite del `firma-service` da **2 078 pruebas: 2 076 en verde, 0 en rojo,
> 2 omitidas**.> **Lo que NO se puede cerrar sin el owner.** El Anexo de Nube tiene **catorce (14) marcadores> diligenciables** (cuatro del RNBD y diez de la ficha del canal) que necesitan evidencia del
> servidor y de la cuenta de correo: **solo el owner la tiene**, y mientras estén vacíos ese> anexo no es firmable. Del abogado quedan **ocho decisiones**: la aprobación expresa de A1,> A2 y A3 con las huellas nuevas, el papel de Google por escrito, la Circular 002 de 2025, el
> RNBD, la validación de los plazos de diez (10) y cinco (5) años, la evidencia del canal de> correo, el alcance de J4 y J9, y **la fecha de vigencia, que la fija el owner**.> **Y un hallazgo de esta ronda:** dos archivos de prueba reales
> (`firma-service/tests/_adversary-e6e7.test.js` y
> `firma-service/tests/routes/__test-isolation.test.js`) **no están versionados**: la regla
> `_*.js` del `.gitignore` de `sgsst-electron-app/` se los traga. Corren en la suite local y
> **no viajan con el repo**.
> **Anterior · 30-oct-2026 — la línea legal cerrada en la v1.3, esperando al abogado:**
> **🆕 30-oct-2026 — la línea legal cerrada en la v1.3, esperando al abogado:**
> El proyecto que está en marcha es el **servicio de firma electrónica de K+AIR**
> (`sgsst-electron-app/firma-service`), y su línea es jurídica: un Acuerdo de Uso que
> tiene que resistir la revisión de un abogado, no solo funcionar. **Esa línea cerró hoy
> en la v1.3**, con la especificación del abogado del 30-oct-2026 (12:59) aplicada
> completa: **T1** (el 5.1 separa los tres deberes legales del artículo 2.2.2.47.6 del
> Decreto 1074 de 2015 de los deberes operativos de K+AIR), **T2** (las políticas de
> seguridad solo obligan si el firmante pudo conocerlas antes de usarlas) y **D1**
> (se elimina la retención indefinida: aparece una **tabla supletoria de conservación
> administrada por K+AIR**, con la precedencia de la tabla de la Empresa, y el *hold* por
> plazo no declarado deja de existir en el texto y en el código).
> **Dónde está hoy.** En producción sigue la **v1.0 del Acuerdo**. La **v1.1 nunca se
> publicó** (la devolvió el abogado el 27-oct-2026 con tres críticos, seis problemas de
> coherencia, tres de datos personales, dos de conservación y ocho controles técnicos).
> La **v1.2 tampoco llegó a aprobarse**: quedó reemplazada por la **v1.3**, que está
> armada y verificada (73.056 B, `2f8884c3…a875`) y **espera la aprobación del abogado**.
> **Los parámetros de diez (10) y cinco (5) años de la tabla supletoria NO se activan en
> producción** hasta que el abogado los valide: el mecanismo está construido, la
> decisión es suya.
>
> **Esto ya no es solo una declaración: es una compuerta en el código.** La tabla de
> conservación declara su propia activación (`aplicacion.activada`) y el planificador la lee.
> Con la compuerta **cerrada** —que es como viene— el plazo por defecto NO es el de la tabla
> sino el de custodia del catálogo (veinte (20) años desde la firma), que es el que estaba en
> vigor; y la fila lo dice, con la fuente `catalogo_sistema`. Las **excepciones legales** no
> dependen de la tabla y siguen aplicando con la compuerta cerrada: el piso del SG-SST y el
> hold del contrato sin término. El respaldo congelado del código también arranca cerrado.
> Abrir la compuerta es un acto expreso del owner, con la validación escrita del abogado:
> ni el código ni una actualización automática lo hacen.
>
> **🆕 30-oct-2026 (noche) — el despliegue a producción:** el owner dijo "pongámoslo en
> producción". La revisión del camino de despliegue encontró tres defectos jurídicos antes de
> tocar el servidor, y los tres están corregidos: (1) el código no leía el estado de la tabla
> y habría activado en producción los plazos no validados (ya está: la compuerta); (2) el
> `git archive` no llevaba `config/`, y sin la tabla en disco el servicio arrancaba con el
> respaldo congelado de **tres** categorías en vez de ocho, **en silencio** (ya viaja, y el paso
> 3 de la guía verifica su hash en disco); (3) el manifiesto apuntaba a un texto del Acuerdo que
> no estaba versionado ni viajaba en el tar, y el readiness del servidor iba a leer un archivo
> inexistente (ya está versionado y ya viaja). **El Acuerdo vigente en producción sigue siendo
> la v1.0**: la v1.3 va preparada, **no vigente**, con `publicado: false` en el manifiesto.
> **Lo que va al abogado** es un paquete de ocho documentos con `SHA256SUMS.txt`, en
> `docs/gestion-humana/firma-electronica/paquete-abogado-2026-10-30/`, con una nota que
> dice los cinco puntos que le quedan y **lo que no viaja**: la constancia contra el
> servidor desplegado, que no se pudo verificar (sin llave SSH y con las cuatro llaves
> de la firma en 401). La **correspondencia texto ↔ código da 21 filas, 21
> implementadas y 0 pendientes**, y se genera con script. El Anexo de Encargo lleva la
> matriz de finalidades (ocho del 10.3: Grupo A siete y Grupo B una no habilitada) y
> el §8 de conservación, **los dos generados desde la fuente única**
> `firma-service/config/tabla-conservacion.json`.
>> **Anterior · v0.1.247 (📦978 · 📦980 — el servicio de firma electrónica, y la v1.2 del Acuerdo que esperaba al abogado):**
> **🆕 v0.1.247 (📦978 · 📦980 — el servicio de firma electrónica, y la v1.2 del Acuerdo que esperaba al abogado):**
> El proyecto que está en marcha es el **servicio de firma electrónica de K+AIR**
> (`sgsst-electron-app/firma-service`), y su línea es jurídica: un Acuerdo de Uso que
> tiene que resistir la revisión de un abogado, no solo funcionar. El último gran hito
> de esa línea era el del 📦868 (6 de octubre); desde entonces avanzó al 📦978 y al
> 📦980, que son lo que este bloque describe.
> **Dónde está hoy.** En producción corre la **v1.0 del Acuerdo**, sellada, con su
> autorización operativa registrada en la base (id 1, tipo OPERATIVA, huella
> `52a490a4…10c04`). La **v1.1 nunca se publicó**: el abogado la devolvió el 27-oct-2026
> con tres críticos, seis problemas de coherencia, tres de datos personales, dos de
> conservación y ocho controles técnicos, y **sin autorizar la publicación**. De esa
> revisión salió la **v1.2**, que quedó armada y verificada (empalme determinista,
> 75/75 comprobaciones) pero **nunca llegó a aprobarse**: fue reemplazada por la **v1.3**.
> **El texto no puede prometer lo que el código no cumple**, y por eso el 📦978 cerró esa
> brecha antes de publicar la v1.2: el buzón corporativo se rechaza **siempre** (y el caso
> queda en el registro append-only de eventos), la confirmación del medio es obligatoria
> para **cualquier** destino, el bloqueo del OTP es **duro** (la salida es una nueva
> solicitud) y la caducidad alcanza a las filas heredadas. La Constancia ya lleva los
> anexos que rigen cada firma, con versión y huella SHA-256.
> **Ese código está commiteado y pusheado, y en `kair-server` la v1.4 YA ESTÁ desplegada desde el
> 3-nov** (medido el 5-nov-2026: 52 migraciones aplicadas, `app/` y `legal/` con fecha del 3-nov).
> El tar del 📦978 ya está armado y verificado desde el commit
> (650 495 B, sha256 `fba78da6…fedeb`), pero el despliegue exige **crear antes
> `/opt/kair-firma/backup.passphrase`** (600, root:root) o el script de respaldos aborta y los
> respaldos dejan de correr, y las migraciones 045 y 046 hay que aplicarlas antes de encender
> el cron de purga.
> **El canal de correo se resolvió por la vía B**: no se cambia de proveedor, se
> **documenta** la transferencia. Con Gmail de consumo, Google es **Responsable** (no
> Encargado) y el envío es una transferencia internacional a EE.UU., un país con
> **nivel adecuado** de protección: la base es ese nivel, **no** la autorización expresa
> del Titular, que es la excepción del artículo 26 de la Ley 1581 para cuando el destino
> *no* tiene nivel. Lo que falta es demostrar medidas, validar con la Circular 2 de 2025 y
> declarar la transferencia en el RNBD.
> **Reglas del repo que no son estilo, sino hechos comprobables:** el texto de la v1.2
> (`acuerdo-v1.2.txt`) esta en `.gitignore` porque es la version que no se publica; **el de
> la v1.3 (`acuerdo-v1.3.txt`) SI esta commiteado**, porque el manifiesto lo declara y el
> readiness lo lee en el servidor: sin el en el paquete, el readiness de produccion lee un
> archivo inexistente y reporta huecos que son puro artefacto del empaquetado. La rama
> `gh-pages` es una COPIA generada de `sitio/`, así que editar uno obliga a
> regenerar el otro. Y el EOL de cada archivo lo fija su test.
>> **Anterior · v0.1.247 (📦868 — Correo que conecta solo, en cualquier PC):**
> **🆕 v0.1.247 (📦868 — Correo que conecta solo, en cualquier PC):**
> Google respondía "Acceso bloqueado — Missing required parameter: client_id / Error 400",
> una pantalla que no menciona K+AIR; peor, el servidor de callback quedaba esperando y el
> siguiente intento daba "Ya hay un flow de autorización activo". **La causa de fondo:**
> `shared/google-auth.js:66` leía las credenciales **solo** de `process.env`, y el `.env`
> **no viaja con el instalador** (ignorado por git, que es lo correcto). Por eso funcionaba
> en el portátil del owner y en cualquier otra máquina no: la app no tenía correo para sus
> clientes, y el único síntoma era un error de Google.
> **Arreglo de producto: que la app traiga las credenciales encima, y que la app no sea
> dueña de que el usuario configure nada.** Cada persona y cada cliente autoriza su PROPIA
> cuenta con el mismo `client_id`, como cualquier botón "iniciar sesión con Google".
> **Probado de punta a punta contra Google:** el owner autorizó con su cuenta real y la bandeja
> conectó. El flujo completo funciona.
> `main.js:2492` corta antes de `startAuth()` si `!googleAuth.available`, mandando el detalle a
> `sendLog`; `google-oauth:status` expone `available`; `config-viewer.html` **no ofrece el
> botón** si no puede completar el flujo y muestra mensajes cortos en humano (del `alert` se
> sacaron el error crudo de Google, "tokens" e "instalación"); `.env.example` reescrito.
> **El error de diseño que el owner recibió:** el primer arreglo era un guard que le
> explicaba el `.env` al usuario final con todo detalle. Eso es un mensaje de desarrollador —un
> cliente de K+AIR no va a editar un archivo que no sabe qué es— y la solución real no fue
> "avisar mejor", sino "que no haya nada que avisar".
> 🚨 **La creencia que casi costó el paquete, y cómo se detectó:** se concluyó que el
> `client_secret` era opcional porque así lo documenta la librería: `google-auth-library` tiene
> `ClientAuthentication.None` y con ese modo **omite** el secreto del body. Todo cuadraba en el
> código. **Pero leer la librería no es verificar el servicio.** Al probarlo de verdad, Google
> aceptó los 5 permisos y el canje devolvió
>     {"error":"invalid_request","error_description":"client_secret is missing."}
> El síntoma era el peor: el navegador decía "Autorización exitosa", el cliente había
> autorizado todo, y al final se perdía la conexión. Media conexión. Un enum que existe en
> el código no significa que el endpoint lo acepte: hay que preguntárselo al servidor.
> 🚨 **Y lo que lo dejó invisible:** los handlers de OAuth usaban `console.error`, que **no
> escribe en `main.log`**. El fallo no dejaba rastro en ningún lado; hubo que reproducir la
> petición a mano (un canje con un código falso revela el error del endpoint) para verlo.
> Ahora los tres escriben en `sendLog` y hay un check que lo vigila.
> 🚨 **Y el repo es PÚBLICO, así que el secret tampoco puede ir en el config versionado.**
> Al commitear, GitHub rechazó el push: `GH013 — Push cannot contain secrets`. Hacerlo privado
> NO es la salida: `package.json` declara `publish: {provider: "github"}` y electron-updater
> pega a la API de releases **sin token**; en un repo privado esa API devuelve **404** y
> **todos los clientes dejarían de recibir actualizaciones**. Repo público ⇒ el secret no
> puede estar en el historial. Solución: `shared/google-oauth-config.js` se versiona **vacío** y
> las credenciales viven en `sgsst-electron-app/.env` (en `.gitignore`). Verificado que
> electron-builder **no excluye `.env`** de los archivos del app, así que un `.env` en la
> máquina que compila **viaja dentro del instalador** y le llega al cliente sin que configure
> nada — el objetivo de producto se mantiene.
> **NUEVO** `main/_verificar-credenciales-build.js` como hook `prebuild` / `prebuild:win` /
> `prebuild:mac` / `prebuild:linux`: si faltan las dos credenciales, **corta el build con exit 1**
> diciendo dónde pegarlas. Mejor que el build falle ahí a que salga un instalador donde el
> correo no conecta, que es justamente el bug que costó la jornada.
> 🚨 **Trampa al pegar credenciales:** el `client_id` se pegó **sin** el sufijo
> `.apps.googleusercontent.com`, que parece decorativo y no lo es: Google contesta 400 igual
> que si estuviera vacío. Al pegar una credencial hay que validar el **formato entero**, no
> que no esté vacía.
> Validado: `main/test-google-oauth-868.js` **57/57** con **21 mutaciones que muerden** (varias
> invertidas: fijan que el secret es necesario, que el repo no puede ser privado y que las
> credenciales no van en el archivo versionado); `test-config-premium-v2.js` 44/44 ·
> `test-hero-fila-840.js` 35/35 · suite 125 · 107 verdes · 18 preexistentes (0 regresiones).
> **Pendiente:** el proyecto sigue en modo "Testing", así que la autorización vence a los
> 7 días. Pasarlo a "Production" exige una **URL de política de privacidad pública**, que
> todavía no existe. Los 5 scopes ya están declarados y coinciden con los del código.
>
> **🛠️ Cierre de la jornada: la app quedó en PRODUCTION y probada con una cuenta nueva**
> El proyecto **KAIR Calendar Sync** quedó en **"En producción"**. Cualquier cuenta de
> Google puede autorizar sin ser agregada una por una, y el `refresh_token` ya no vence a
> los 7 días. **Probar con una cuenta que nunca estuvo en la lista de prueba era el paso
> decisivo**: en modo Prueba esa cuenta no podría autorizar, así que conectar Demonstró
> que la publicación sirvió y no solo que quedó el cartel puesto.
> El botón de publicar estaba apagado porque faltaban la página principal y la URL de
> política de privacidad. Se creó el sitio en GitHub Pages:
> **https://reivaj640.github.io/SG-SST-E/**
> La política **no es un placeholder**: cada afirmación se verificó contra el código.
> El contenido de los correos no sale de la máquina del cliente (`main/email-sync.js`
> → SQLite local); el `.kairsync` de `main/sync-serializer.js` no incluye las tablas de
> correo; `"sync-bridge"` es IPC y `sync-service.js` usa `fs` sobre una carpeta local; no hay
> telemetria; el único canal propio es el **servidor de firma que la empresa tenga
> configurado** (PDFs a firmar, separado del correo; la URL sale de `secrets.enc`, así que
> `firma.k-air.com` es el de una empresa concreta, no uno fijo). Incluye la **Ley 1581 de
> 2012** de Colombia. Y declara la debilidad real: los
> tokens se guardan sin cifrar.
> **🛠️ El sitio vive en `sitio/` + la rama `gh-pages`, NO en `docs/`.** `docs/` ya
> tenía contenido interno (protocolos SST, planes de gestión,
> `investigacion-seguimiento-embarazo-sst-colombia.md`); publicar Pages desde ahí lo habría
> puesto como sitio web oficial. Con la rama `gh-pages` solo se publica el sitio, y se
> verificó que `/docs/`, `/Portear/` y `/sgsst-electron-app/` dan 404 allí.
> `⚠️ La rama `gh-pages` es una COPIA generada de `sitio/`**: si se edita una hay que
> regenerar la otra.
> **Pendientes** (cola completa en `Historial.md`): la verificación de la app (~10 días hábiles,
> con Search Console y video) para sacar el aviso de "app no verificada"; **tope de 100
> usuarios de por vida del proyecto, sin reset**; tokens sin cifrar; y 📦862 (ancho de
> la tarjeta de ingreso) que sigue **sin commitear** en `index.html` y `styles.css` — son
> cambios del owner de una sesión anterior que esta jornada no tocó.
> **Resuelto al cierre**: el correo de soporte del sitio ya no es provisorio, es
> `adminkair@gmail.com` (`e373fdce`), y la rama `gh-pages` se regeneró en `9c8fbfb7`.
>> **Anterior · v0.1.246 (📦867 — Fase 4 del mapeo de estructura, progreso real en pantalla):**
> **🆕 v0.1.246 (📦867 — Fase 4 del mapeo de estructura, progreso real en pantalla):**
> Quinta y última etapa del plan de 5 fases, y la primera con cambios visibles. El overlay del
> mapeo **muestra los archivos y las carpetas contados de verdad** mientras el escáner corre, y
> desaparece el texto fijo "Tiempo estimado: 10-60 segundos" (`config-viewer.html:3128`), que
> nunca se calculó y que en una carpeta de Drive quedaba corto por dos órdenes de magnitud
> (medido: 1.241 s de reloj contra 4,45 s de CPU — 99,6 % esperando la red).
> El avance viaja por **`stderr`**: `map_directory.py` emite `[PROGRESO] archivos=N carpetas=N`
> con `_avisar_progreso()` (amortiguado a 250 ms con `time.monotonic()`, forzado al arrancar y al
> cerrar), `main.js` engancha `child.stderr` y reenvía por el canal IPC `mapeo-progreso` con guard
> de `event.sender.isDestroyed()`, `preload.js` expone `onMapDirectoryProgress(cb)` con su función
> de baja, y `config-viewer.html` pinta el contador y suelta el listener en los **tres** caminos de
> salida. **stdout queda con una sola línea de JSON puro** (contrato de 📦866): por eso el
> progreso va por stderr y el test lo muerde con un bite test real. `execFilePromise` dejó de ser
> un `promisify(execFile)` pelado —ahora es un wrapper que cuelga `.child` en la promesa— porque
> la de promisify no expone el proceso hijo y no había dónde enganchar el stream; los otros call
> sites no leen `.child` y no cambian de comportamiento. Validado: `py_compile` OK, `node --check`
> OK, test nuevo `test-mapeo-estructura-867.js` **44/44** con **11 mutaciones que muerden**, tests
> 863 **36/36** + 865 **15/15** + 866 **20/20**, suite **124 · 106 verdes · 18 preexistentes**
> (0 regresiones). Cache-bust: `renderer.js?v=20261006-mapeo-fase4`.
> Validación adicional fuera del repo: se extrajeron y ejecutaron el wrapper y la regex
> **reales** de `main.js` contra un fixture de 2.500 archivos (15/15). Las muestras de progreso
> llegaron a los 81 ms y 114 ms, antes de que el proceso terminara (125 ms) — el avance se
> escucha en vivo, no bufferizado. Falta decidir si esa prueba entra como test al repo.
>
> **Anterior · v0.1.245 (📦866 — Fase 3 del mapeo de estructura, tamaño −97,8 %):**
> Cuarta etapa del plan de 5 fases. `Portear/src/map_directory.py` **deja de emitir `files[]`,
> `file_count`, `dir_count`, las entradas `errors` por nodo y el indentado `indent=2`**, y los
> errores de lectura van a `stderr` (`print(..., file=sys.stderr)`) para no contaminar el stdout,
> que debe seguir siendo **JSON puro en una sola línea** (la Fase 4 manda progreso por `stderr`).
> Los consumidores totales se conservan: `total_files`/`total_folders` se llenan con un contador
> de módulo (`_contador`, reiniciado en `map_directory()`) porque los leen `renderer.js:7158/7160`
> y `main.js:4337/4338`; `formatStructureForLog` ya guardaba `if (node.files)`. También se quitó
> el bloque por archivo (stat + extensión), que ya no tenía destino. Medido contra un fixture de
> 2000 archivos: **934.437 bytes / 19.219 líneas / 2.941 ms → 20.877 bytes / 1 línea / 162 ms
> (−97,8 % de tamaño)**. Validado: `py_compile` OK, tests 863 **36/36**, 865 **15/15** y el nuevo
> `test-mapeo-estructura-866.js` **20/20** (8 checks de mordida que fallen con el código previo),
> suite completa **123 · 105 green · 18 fallos preexistentes** (0 regresiones). Cache-bust:
> `renderer.js?v=20261006-mapeo-fase3`.
>
> **Anterior · v0.1.244 (📦865 — Fase 2 del mapeo de estructura, velocidad sin SHA-256):**
> Tercera etapa del plan de 5 fases. `Portear/src/map_directory.py` **elimina `hashlib`,
> `_calculate_checksum` y el campo `checksum`** — el SHA-256 sobre 1,73 GB era ≈99,6 % de los
> 760+ s y su resultado no lo consume nadie. El recorrido pasa a un solo pase con `os.scandir`,
> `scan_date` sale real (`datetime.now().isoformat()`, antes `null`), los errores de lectura se
> reportan (`size: None` + entrada en `errors`), y la semántica de symlink se conserva (atajo a
> carpeta → nodo EMPTY, a archivo → archivo, roto → omitido). Validado: `py_compile`
> OK, test de Fase 0 sigue 36/36, test nuevo `test-mapeo-estructura-865.js` **15/15** con prueba
> de mordida (los 6 checks de cambio fallen con el código viejo), suite **122 · 104 green ·
> 18 fallos preexistentes** (0 regresiones). Cache-bust: `renderer.js?v=20261006-mapeo-fase2`.
>
> **Anterior · v0.1.243 (📦864 — Fase 1 del mapeo de estructura, `maxBuffer`/`timeout`):**
> Segunda etapa del plan de 5 fases. `execFilePromise` (`main.js:4311`) ahora pasa
> `maxBuffer: 64 * 1024 * 1024` (64 MB) y `timeout: 30 * 60 * 1000` (30 min): el techo de
> 1 MiB del `stdout` ya no corta el JSON de ~2,98 MB y `JSON.parse(stdout)` puede completarse.
> Validado: `node --check main.js`, test de Fase 0 36/36, suite completa 121 · 103 green ·
> 18 fallos preexistentes (baseline, 0 regresiones). Cache-bust:
> `renderer.js?v=20261006-mapeo-fase1`.
>
> **Anterior · v0.1.242 (📦863 — Fase 0 del mapeo de estructura, contrato en pruebas):**
> Arranca el plan aprobado de 5 fases para que "Mapeando Estructura de Documentos" termine.
> Hoy tarda **760+ s** y **nunca completa**: `map_directory.py` hashea con SHA-256 los 1,73 GB
> (≈99,6 % del tiempo) y el JSON de ~2,98 MB se pasa del tope de 1 MiB del `stdout` de
> `execFile`, así que `JSON.parse(stdout)` (`main.js:4322`) revienta siempre al final.
> Esta fase **no cambia código**: crea `main/test-mapeo-estructura-863.js` (36 checks) que fija
> el contrato antes de optimizar — corrida real del script contra un fixture temporal (con
> fallback si la máquina no tiene Python), `root`/`structure.path` absolutos,
> `subdirectories` como dict, el pipeline completo (`map-directory` → `execFilePromise` →
> `JSON.parse`) y las dos consumidoras extraídas y ejecutadas (`searchInStructure` y
> `formatStructureForLog`). **Sin chequear** nada que las fases siguientes sacan: `checksum`
> (Fase 2), `files[]`/`file_count`/indentado (Fase 3), `scan_date` (Fase 2).
> Cola: Fase 1 `maxBuffer`/`timeout` (📦864) → Fase 2 velocidad sin SHA-256 (📦865) →
> Fase 3 tamaño sin `files[]` (📦866) → Fase 4 progreso real stderr→IPC→UI (📦867) →
> Fase 5 backlog (📦868).
>
> **🆕 v0.1.241 (📦862 — el admin deja de quedar sin salida):**
> `showHomePage` filtraba las empresas por `Array.isArray(overrideCompanies)`, que es `true`
> incluso para `[]`, y como `initializeApp()` **siempre** recibe un array (`renderer.js:3604`),
> esa rama ganaba siempre y la del admin era **código muerto**. Un admin sin empresas asignadas
> veía cero empresas y el mensaje "contacta a administración", que es el de un usuario normal.
> Ahora se decide **por rol primero**: el admin ve todas las empresas registradas y un usuario
> normal sigue viendo solo las suyas. El mensaje también decide por rol.
> Ojo: arreglarlo solo con `.length > 0` habría dado a un no-admin **todas** las empresas.
> **Había un segundo motivo:** `checkIsAdmin()` derivaba el rol **solo** de
> `currentUser.companies`, así que con `companies = []` —el caso del admin global, que por
> definición no tiene empresas asignadas— daba `false`. El backend ya mandaba `user.isAdmin`
> resuelto (`main.js:1628`) y el renderer lo ignoraba. Arreglar solo el orden de las ramas no
> bastaba: `esAdmin` seguía en `false` y el mensaje seguía siendo el equivocado.
> Y el Inicio oculta el sidebar siempre, así que con cero empresas el admin no tenía forma de
> llegar a la configuración: ahora recibe un botón **Ir a Configuración**.
> Test `main/test-admin-empresas-862.js` (17 checks) que ejecuta `checkIsAdmin()` y el bloque
>> **🆕 v0.1.240 (📦861 — el explorador de archivos deja de mentir):**
> El módulo 1.1.1 (Responsable del SG) está **replicado 15 veces** en `modules/`: el 1.1.1 es el original y los otros
> catorce son copias. Tres bugs del original eran quince bugs.
> **Lista congelada**: el `catch` de la carga mostraba un toast de 5 s y **nunca redibujaba**, dejando
> bloques grises mudos para siempre. Ahora hay estado de error con botón **Reintentar**.
> **Vacío ≠ error**: `result.files || []` convertía cualquier fallo en "Carpeta vacía", y el
> usuario concluía que había perdido sus archivos. Ahora la decisión vive en la función pura
> `_normalizarLista()` (`{ok, files, mensaje}`).
> **Arrastre**: el texto pedía arrastrar "aquí" y el único `drop` estaba en las carpetas de la izquierda.
> Ahora el panel central acepta el arrastre y sube a la carpeta visible.
> **Botón Subir**: era verde (`#28a745`); el verde en K+AIR es "cumplido", no "acción
> principal". Ahora usa el azul del shell (`#2057b8`), junto con los 7 valores `rgba()` del primario
> que estaban escritos a mano.
> **PDF**: se veía con el visor nativo del navegador mientras Word/Excel usaban el de K+AIR; la
> causa era `fileExt !== `pdf`` en `responsable-sg-logic.js`. **Solo en el 1.1.1**: los 15 tienen
> 4 variantes de `_loadPDF` y 3 formas de ruteo, así que replicarlo sin abrir la app sería a ciegas.
>
> **🆕 v0.1.238-239 (📦858-860 — la fecha del correo, y el día como eje de filtro):**
> **📦860 fecha sobre la hora**: la fila del correo pintaba solo la hora, así que con la bandeja
> mezclando días no se sabía de cuándo era cada correo. Ahora `fechaFila(m, hoy)` —función pura,
> con los getters **locales** y no `toISOString()`, que es UTC y correría un correo de las 21:00
> al día siguiente— da la línea de arriba; el año sale solo si difiere del actual. El render de la
> fila es **uno solo**, así que cubre entrada, enviados y no leídos sin código duplicado. El hover
> pasó a ocultar las dos líneas, porque los iconos de acción son `position: absolute` y la fecha
> visible los tapaba.
> **📦859 redactores en pila**: ventanas múltiples apiladas en vertical abajo a la derecha, con
> arrastre desde la barra de título, estado minimizado y tope de 6 con aviso. El bug: `.compose-panel`
> declara `min-height: 360px` y el estado minimizado pedía `max-height: 48px`; en CSS gana el
> `min-*`, así que la ventana quedaba de 360px con un bloque blanco vacío. Todo estado alterno
> tiene que anular los `min-*` explícitamente.
> **📦858 el día como eje**: `state.mailDia` y `state.miniMes` son estado propio del mini, no tocan
> el calendario grande, y se componen con chip, búsqueda y labels. La app solo tenía 25 correos en
> memoria de 131 (`PAGE_SIZE`), así que el filtro por día se resuelve con un rango de fechas en la
> consulta de la caché SQLite.
>
> **🆕 v0.1.226 (📦826-833 — Medicina Preventiva · el programa SVE de 3.1.2 pasa a usable de verdad):**
> **📦826 interfaz por secciones**: carpeta nueva `modules/gestion-salud/medicina-preventiva/sve/` (vistas,
> seed, core, app, CSS, fuentes,
> vendor lucide/xlsx) montada dentro del programa 3.1.2 con carga perezosa por sección en orden obligatorio; plantilla SVE v2 con 5 secciones reales (Dashboard,
> Casos, Plan PHVA, Indicadores,
> Áreas expuestas) + migración `20260930-sve-template-v2`; **dataset por programa** (`STORAGE_KEY` con sufijo `window.SVE_PROGRAMA_KEY`) — dos programas SVE no se pisan.
> **📦827 datos a SQLite**: 8 tablas `mp_sve_*`, 13 canales `medprev:sve:*`,
> auth dura en mutaciones (decisión de la auditoría de seguridad 2026-09-29),
> migración idempotente `medprev:sve:migrar` desde localStorage,
> y las 8 tablas entran al `.kairsync` — antes el contenido del programa NO viajaba entre PCs ni sobrevivía a reinstalar.
> **📦827-fix PK compuesta** `(programa_id,
> id)` en casos/actividades + UNIQUE/FK compuestas en meses; **espina `anios_json`/`medidas_json` con
> RELLENO** desde `mp_sve_indicadores_valores` (sin ella el Dashboard reventaba con "Cannot read properties of
> undefined" hasta re-guardar).
> **📦827-fix-2**: `aplicarMigracionesMedprevSve(db)` único con `foreign_keys` apagado — con claves encendidas
> el `DROP TABLE` de la padre disparaba `ON DELETE CASCADE` y borraba los meses ANTES de copiarlos (medido
> 32→0).
> **📦828 KairConfirm**: barrido anti-huérfanos de backdrops + retiro del velo en el realm del padre (medido:
> `window.parent.setTimeout` desde el iframe **nunca** ejecuta el callback) + `pointer-events:none` mientras
> se va.
> **📦829 KAIRToast**: timers y clic de la X delegados al `KAIRToast` que sobrevive en la ventana principal (el iframe destruido mataba el timer y el toast quedaba pegado).
> **📦830 indicadores editables**: botón Editar por tarjeta (años, valores, meta, definición),
> columna `extra_json` en las 3 partes del schema (CREATE + ALTER idempotente + reconstrucción en la migración v2 — la trampa de `CREATE TABLE IF NOT EXISTS`),
> adaptadores `_extraDe`/`_extraHacia`, `updateIndicador` en el store.
> **📦831 pulido**: fix de raíz `U.el` camelCase→kebab-case (descartaba estilos en silencio),
> rejilla 2 columnas, errores inline por campo con foco al primero; `.gitignore` con residuos de Playwright.
> **📦832**: "Registros de morbilidad" → "Casos SVE por año" (agrupa seguimientos por año exacto).
> **📦833 alta de análisis**: botón "Nuevo período" + modal con validación vacío/duplicado (conserva lo
> tecleado) + `addAnalisis` persistiendo por `medprev:sve:analisis:guardar`; test
> `test-sve-analisis-agregar.js` (40 checks) y verificación visual E2E con 5 capturas en
> `docs/capturas/833-analisis/`.
> **Suite 512/512** (9 tests).
> **Dato de sesión**: la fila de prueba "prueba 833" ya no existe en ninguna parte — el auto-sync al abrir la
> app (`main.js:10416` → import `.kairsync` → `_reinsertarHijo`) la barrió; los hijos se reescriben
> incondicionalmente (LWW solo por padre),
> así que un análisis nuevo en PC A se pierde si PC B importa con dataset viejo antes de que A exporte (borde de diseño conocido,
> preexistente del 📦827). Bump 0.1.225 → 0.1.226.

> **🆕 v0.1.224 (📦824-ui — el bloque con marco es COMPARTIDO + pantallas a todo el ancho):** 📦824 arregló los DATOS del submódulo 1.1.3; este paquete es la INTERFAZ,
> en 3 pedidos sucesivos del owner.
> **(1) Homogeneidad:** los períodos cargados iban sueltos sobre el lienzo mientras los tiles de Drive sí tenían recuadro → los cargados entraron en su propio panel (`.sel-bd`).
> **(2) "Usá todo el espacio disponible":** el vacío era DOBLE y por eso quitar una sola cosa no lo resolvía —
> (a) `.content-area`/`.pres-home` topeados a `max-width: 1400px` + `margin: 0 auto` (~280px de lienzo por
> lado) y (b) los grids con `repeat(auto-fill,
> ...)`, que **crea columnas aunque estén vacías y les asigna ancho**: el hueco no desaparecía,
> **se mudaba de los márgenes exteriores al interior del recuadro**, que se ve peor porque el marco lo delata.
> Fix: `max-width: none` + `auto-fit` en los 4 grids (accesos, herramientas, períodos, tiles de Drive).
> **REGLA: en un grid dentro de un panel, `auto-fit`; y si la pantalla estaba topeada,
> quitar el tope — los dos efectos se suman.** Con pocos años las cards se ensanchan,
> así que la card de período **se reacomoda sola sin media query** (`flex-wrap` + `flex-basis`): angosta (4+ años) se apila exactamente como el diseño aprobado,
> ancha reparte en dos zonas.
> Para eso hizo falta **`align-items: stretch` en `.year-card--bd`**: la base `.year-card` es `flex-direction: column` + `align-items: center`,
> o sea **cada hijo se encoge a su contenido** (con card angosta no se nota; al ensancharse,
> todo se amontonaba en el centro).
> **El marco pasó a ser COMPARTIDO:** estaba escrito DOS veces (copia en el selector + copia en el home),
> se veían iguales por casualidad y no por construcción.
> Ahora vive una sola vez en `shared/kair-components.css` (`.kair-block`, `.kair-block__head`, `__chip`,
> `__text`, `__title`, `__sub`, `.kair-block__panel`,
> `.kair-block__grid`) y cada pantalla declara solo lo suyo (el `minmax` de su grid + su layout local).
> **CUIDADO con el nombre: `.kair-panel` YA ESTÁ TOMADO** — lo usa
> `modules/verificacion/revision-alta-direccion/revision-alta-direccion.css` como panel de layout con hijos
> `.fijo`/`.scroll` y está documentado en AGENTS.md con otro significado; por eso el marco es
> `.kair-block__panel`.
> **`kair-` no es un namespace libre: grepear antes de crear una clase `kair-*`.** Home: los dos bloques (accesos + herramientas) llevan panel y encabezado propio,
> las tarjetas grandes reciben flecha `::after` a la derecha (al ocupar todo el ancho quedaban con vacío lateral),
> y murió el CSS muerto del v1 (`.portal-card`, `.portal-header`, `.portal-logo`, `.back-btn-internal`,
> `.hero-title`, `.hero-subtitle`, `.status-pill`, `.quick-actions-title`,
> `fadeIn`) + el breakpoint de 768px → **el home queda sin un solo `@media`**.
> El grid exterior del selector pasó a **una sola columna** (todos sus hijos ocupan la fila con `grid-column: 1/-1`).
> **(3) La franja fantasma del borde inferior:** no era una ilusión,
> era el **toast "oculto" asomando ~4px** (barra blanca + filete azul).
> `transform: translateY(150%)` es un % de la **altura propia** del elemento,
> no de la distancia a cubrir; con `bottom: 2rem` y 53px de alto quedaba a `32px − 0,5×alto` del borde.
> Fix: `translateY(calc(100% + 2rem))` + `opacity: 0` (y `.show` con `opacity: 1`).
> Mismo patrón copiado en `modules/gestion-integral/politica/politica-view-temp.html`,
> archivo MUERTO (el módulo carga `politica-view.html`): se reporta, no se toca.
> **GOTCHA DEL ARNÉS (costó un "arregle" equivocado):** con `BrowserWindow({ show: false })` Chromium NO
> produce frames → las transiciones CSS no avanzan y `getComputedStyle()` devuelve el valor ANTERIOR al cambio
> de clase,
> con un paso de atraso; `capturePage()` puede devolver un frame viejo.
> El síntoma: la clase "visible" está puesta, el DOM la confirma, y la captura muestra el estado escondido.
> Para medir un estado animado hay que inyectar `* { transition: none !important; animation: none !important }` o mostrar la ventana.
> **GOTCHA DE HERRAMIENTAS:** armar texto con acentos en PowerShell (`[char]0xED` + `+` dentro de un arreglo) **parte la cadena en varios elementos** — dejó `Ajustar rubros,
> categor` en una línea y `í`, `as y l`, `í`, `mites...` en las siguientes,
> y el HTML se rompió con `div` huérfanos.
> Escribir el bloque con la herramienta de escritura (UTF-8) a un archivo auxiliar y empalmarlo leyendo ese archivo; después **contar `<div>` abiertos vs cerrados**.
> Verificado: validador propio 40 checks, `node -c` limpio, **tests 473/473**,
> y render a 1913×1022 (ventana real) en 4 escenarios.
> Cache-bust `?v=PRESUP-20260929-824-home-blocks` (home) y `?v=PRESUP-20260929-824-shared-block` (selector).
> Sin cambios de comportamiento: import, export, `bulk-save`, IPC y esquema intactos. Bump 0.1.223 → 0.1.224.

> **🆕 v0.1.223 (📦824 — feat(presup): la BD es la fuente de verdad y el Excel es la plantilla):** El submódulo 1.1.3 guardaba en el Excel de Drive y la BD era un espejo parcial.
> `bulk-save` hacía `DELETE` + reinsert del payload,
> y **lo que la grilla no viajaba se perdía en silencio**: la categoría (col B del Excel),
> el `numero_excel` y los agregados.
> La "preservación" de la categoría consultaba `presupuesto_partidas` **dos líneas después del DELETE**,
> sobre la tabla ya vacía → siempre `NULL`.
> Incidente real: el 2026 de Tempoactiva quedó con `0/14` categorías,
> agregados en `NULL` y `asignado=9.366.043` de `27.819.284`.
> Lo engañoso: la preservación del `ejecutado` **sí** se leía antes del borrado,
> así que el ejecutado se salvaba y hacía pensar que el handler estaba bien — una mitad funcionaba y la otra consultaba la tabla muerta.
> **REGLA: en un handler que borra y reinserta,
> TODA la preservación debe leer de un snapshot tomado ANTES del `DELETE`. Si un campo se preserva y otro no,
> sospechá que el que no se preserva lee después del borrado.** Defensa: snapshot `numero → {descripcion,
> numero_excel,
> asignado_anual}` antes del DELETE; `ejecutado_acumulado` y `porcentaje_eje` se recalculan desde los meses (que sí son dato real y cuadran con la col E).
> **EL ACT-FO-043 NO TIENE PRESUPUESTO MENSUAL:** la col D es `ASIGNACION PRESUPUESTO ANUAL` (un número) y las col G-R son `EJECUCION PRESUPUESTAL` ENE…DIC (12 números).
> La tabla `presupuesto_valores_mensuales` tiene `asignado` Y `ejecutado` por mes,
> así que el import inventaba el asignado mensual como `anual/12` — y la grilla mostraba ESE invento (`20.000
> / 208.333,33 / 166.666,67` en partidas con el mes en cero) mientras la ejecución real (los $2.000.000 de
> abril) no aparecía.
> Ahora ENE–DIC muestran `valores[m].ejecutado` y la fila TOTAL suma ejecución; el mensual `asignado` queda solo para la curva "programada" del dashboard y **nunca se muestra en la grilla**.
> **El anual NUNCA se deriva sumando los meses:** sale de la col D y se preserva.
> Con `_redondearMoneda()` (2 decimales) + remanente en DICIEMBRE,
> `SUM(meses) == anual` exacto — sin eso `10.000.000/12` daba `9.999.999,999999998` y ninguna suma cuadraba.
> Lector, `_calcularResumen` y `_presupuestoStatsDesdeBd` usan `asignado_anual`, no `SUM(v.asignado)`.
> **Export con plantilla real** (`_buildPresupuestoXLSXAsync`): `workbook.xlsx.readFile()` es asíncrono y sin
> `await` caía al fallback pelado; ahora se exporta ENCIMA del archivo oficial conservando encabezado,
> ACT-FO-043, merges y firmas.
> La fila `TOTAL AÑO` se escribe con la **suma real** (el Excel de Tempoactiva la trae con la fórmula
> duplicada: declara $55.638.568 vs $27.819.284 reales) y los declarados se guardan aparte como **avisos**.
> **BUG de merges:** la plantilla combina la categoría en `B11:B22` (12 partidas); escribir sobre una celda esclava no agrega texto — ExcelJS lo guarda en el master,
> y 12 filas quedaban con la categoría equivocada (y si el TOTAL/IPC caía en el rango,
> sus valores se perdían). Se desarman los merges que se solapan con `[10,
> 10+N-1]` y se reconstruyen por bloque real; el del encabezado (`B8:B9`) queda intacto.
> **Crash `this._handleOpenBudgetFromDB is not a function`:** el método se llama `_handleOpenBudgetFromBD` (BD,
> no DB) — 442 tests de backstory no lo veían porque el `postMessage` del renderer nunca se ejecuta en un test; agregado `test-presupuesto-824-dispatch.js` (estático,
> parsea el `switch`) + barrido de los 34 módulos `*-logic.js` que halló **1 crash real más**: `this._showAutoFillToast()` en `copasst-logic.js`.
> **Test que faltaba:** `test-presupuesto-824-roundtrip.js` importa el Excel real y **guarda con el payload que realmente manda la grilla** — los demás importaban y ya,
> nunca guardaban después de importar; al reintroducir el bug baja a 14/17 con el síntoma exacto `0/14`.
> **Gafas recalibradas:** 5 tests affine afirmaban el contrato viejo (meses = asignado) — un test que "pasa" no prueba que el contrato sea el correcto,
> si código y test comparten el malentendido ambos dan verde. **Tests 473/473.** Bump 0.1.222 → 0.1.223.

> **🆕 v0.1.222 (📦823 — feat(notifs): el toast dice QUIÉN escribió + "Ver" lleva al correo):** El toast de "1 correo nuevo" solo mostraba el asunto,
> sin remitente, y con un `*` suelto bajo el título. Además el botón "Ver" hacía 3 cosas mal.
> **El dato ya existía** en la base (`email_threads.last_sender_name` / `last_sender_email`); faltaba el camino.
> Cadena recorrida completa: (1) `main/notifications-email.js` — el `SELECT` suma las 2 columnas + helper
> `formatRemitente()` (nombre+email → `Pausas Activas (pausas@acme.com)`; solo email → `noreply@acme.com`;
> nombre==email no se repite; vacío → `''` sin inventar; recorta a 90 chars con `…`); el payload emite
> `remitente` + `remitente_nombre` + `remitente_email`.
> (2) `main/notifications-bridge.js` — columna `remitente TEXT` en `SCHEMA_SQL` + `migrateNotificaciones()` (ALTER TABLE idempotente vía `PRAGMA table_info`) + `listar` expone `remitente`.
> (3) `main/notifications-service.js` — el `INSERT` persiste el remitente y `_asegurarSchema()` también aplica la migración.
> (4) `renderer.js` — subtítulo del toast = `De: <remitente>`.
> (5) `shared/kair-alerts.js` — la lista suma la línea `De: …` + `styles.css` con `.kair-alerts-notifs-item__from`.
> **MIGRACIÓN (importante):** `CREATE TABLE IF NOT EXISTS` NO altera tablas ya creadas,
> así que sin un `ALTER TABLE` aparte el INSERT del service reventaría en las BDs existentes.
> La migración se exporta y la ejecutan los DOS lados (bridge y service) para no depender del orden de
> arranque: si el timer del service hace su primer INSERT antes de que `main.js` registre los handlers,
> igual encuentra la columna. **Fix del `*`:** el subtítulo era `companyKey` y para el buzón global es `'*'`,
> que != `currentCompany` → pintaba el asterisco.
> Ahora es el remitente para correos; la empresa solo para eventos y solo si no es `'*'`.
> **Fix del botón "Ver"** (`onClick` → `badge.click()` → `_togglePopover()`): (a) abría la pestaña activa (`localStorage`,
> default `pendientes` = eventos),
> así que un correo se mostraba en la tab equivocada; (b) si el panel ya estaba abierto lo CERRABA (toggle,
> al revés de lo que promete "Ver"); (c) el toast no se cerraba (`autoClose: 0` + nunca llamaba `remove()`).
> Ahora `KairAlerts.openTab(tab)` (abre en tab concreta, nunca alterna,
> persiste la preferencia) + `KairAlerts.openFromToast(tipo)` (elige tab por tipo Y cierra el toast).
> **Refactor:** la lógica del botón vivía en `renderer.js` (6000+ líneas acopladas a Electron,
> intestable) → movida a `kair-alerts.js` para verificarla con jsdom; `renderer.js` delega y conserva el fallback al `badge.click()`.
> **E2E nueva** `tests/notificaciones-toast-e2e.js` (jsdom contra los archivos REALES de `kair-alerts.js` + `update-notifications.js`,
> 5 escenarios,
> 25 checks: llega correo → Ver → notifs persistida + toast borrado; panel ya abierto → NO se cierra; 3 clics
> seguidos; evento → pendientes + sin `*`; evento con `*` → sin subtítulo; sin KairAlerts → fallback
> silencioso).
> **Gotcha jsdom:** el harness necesita `url: 'https://kair.local/index.html'` — con `file://` el
> `localStorage` lanza `SecurityError: localStorage is not available for opaque origins` y el módulo no carga
> ni una línea (el error sale como `DOMException {}` sin mensaje útil).
> **Tests 222/222** (eran 155,
> +67): E2E 25 + bridge 32 (+4) + email 17 (+10) + ui 52 (+16) + service 10 + wiring 11 + fuentes 52 + seguridad 23.
> Además el check del cache-bust del test de UI dejó de estar acoplado a la fecha literal (`20260923-notifs-size`) y valida el patrón `?v=\d{8}-` + el token vigente,
> para que no envejezca con cada paquete. Cache-bust `?v=20260928-notifs-ver`. Sin cambios: detección, dedupe,
> gate de seguridad, sync de Gmail, tabla `email_*`, layout de las 2 tabs.
> Los correos ya persistidos quedan con remitente vacío (columna nueva). Bump 0.1.221 → 0.1.222.

> **🆕 v0.1.221 (📦819-822 — Informe PRI: impresión por caso + retorno al portal):** Cuatro iteraciones sobre
> `modules/gestion-salud/ausentismo/informe-pri-builder.html` (único archivo de código tocado; `renderer.js` y
> el bridge IPC intactos).
> **📦819 impresión bifurcada**: `exportToPDF()` decide por `currentPage` — `0` (Resumen General) genera el
> consolidado con resumen + todos los casos del periodo → `Resumen_General_<FECHA_HORA>.pdf`; `>= 1` genera
> solo ese caso,
> sin resumen → `<NOMBRE>_<CÉDULA>_<FECHA_HORA>.pdf`.
> `Ctrl+P` y el botón pasan por el MISMO `exportToPDF()` (una sola ruta, no se desincronizan).
> Label dinámico "Imprimir informe" / "Imprimir este caso".
> Guard si el caso seleccionado ya no existe tras cambiar el filtro de fechas (aborta con aviso en vez de PDF vacío).
> Paginación adaptada a 1 caso ("Página 1 de 1", sin flechas). Helper `_slug()`: NFD + strip de diacríticos,
> espacios → `_`, conserva guiones, maneja nombre vacío.
> Ejemplo real: `CARELIS DEL CARMEN CARIDAD CALDERON` + `1047239028` → `CARELIS_DEL_CARMEN_CARIDAD_CALDERON_1047239028_2026-09-28_17-25-58.pdf`.
> **📦820 botón "Volver al Módulo"** visible en `.builder-actions` (X conservado) + `closeReportBuilder()` reescrito a multi-contexto,
> porque el builder se abre por 3 rutas y el código viejo (postMessage a `window.parent`) solo resolvía una:
> (a) `window.opener` → focus + close; (b) `window.parent !== window` → postMessage al padre + retiro del
> frameElement a 400ms; (c) `window.parent === window` (carga directa) → vía renderer.
> ESC delega a `closeReportBuilder()` (antes tenía lógica propia). Guard anti-doble-ejecución `_priClosing`.
> **📦821 FIX CRÍTICO del TypeError que colgaba la app**: `TypeError: Cannot set properties of undefined (setting 'innerHTML') at render (rendicion-viewer.js:138:29)`.
> Causa: la rama de carga directa caía a `window.render()`,
> y ese global NO es del shell de ausentismo — lo declara
> `modules/gestion-integral/rendicion-cuentas/rendicion-viewer.js`; invocado sin contexto su `container` queda
> undefined y antes de morir alcanzaba a tocar el DOM de otros módulos.
> Fix: usar el `postMessage` que renderer.js SÍ soporta para este caso — su listener acepta mensajes de la propia ventana (`renderer.js:1396`,
> `isFromSelf = event.source === window`). `window.render()` salió por completo del archivo.
> **📦822 destino de retorno**: el handler `back-to-module-request` (`renderer.js:1583`) hace `currentSubmodule = null` + `showModuleContent(currentModule)`,
> o sea devolvía a la pantalla de tarjetas de Gestión de la Salud en vez del portal.
> Ahora la rama directa llama `showSubmoduleContent(#content-area, currentModule,
> currentSubmodule)` (`renderer.js:5075` → `showMedicionAusentismoContent` → `MedicionAusentismoComponent` → `renderMainView` → iframe con `medicion-ausentismo-home.html`).
> **Bug preexistente detectado y NO corregido (fuera de alcance)**: `renderer.js:1606-1615` llama
> `showSubmoduleContent(currentSubmodule)` con 1 solo argumento cuando la función exige 3 — ese handler está
> roto.
> Cadena de retorno: showSubmoduleContent → (sin submódulo) postMessage → red de seguridad 800ms (`showSubmoduleContent` → `showModuleContent` → `showHomePage` → reload).
> Validado por el owner en la app (botón, X y ESC vuelven al portal; TypeError desaparecido).
> `node -c` OK sobre 1842 líneas de JS embebido. Bump 0.1.217 → 0.1.221.

> **⚠️ REGLA TRANSVERSAL (aplica a TODO el código inyectado en el shell):** nunca invocar un global genérico (`render`,
> `init`, `load`, `update`, `close`, `open`) desde código que se inyecte en el documento del shell.
> Cada módulo se carga como classic script en el MISMO documento,
> así que sus funciones de nivel superior se vuelven globales del `window` y los nombres chocan entre módulos sin relación (este exact bug pasó con `render` de Rendición de Cuentas).
> Para volver a pintar contenido usar SOLO las APIs con nombre propio del shell: `showModuleContent(module)`,
> `showSubmoduleContent(container, module, submodule)`, `showHomePage()`.
> Y ojo con la firma: `showSubmoduleContent` EXIGE 3 argumentos.

> **🆕 v0.1.217 (📦818 — feat(gh-home): home de Gestión Humana con hero + métricas en 4 columnas y progress
> bars):** El home (Resumen) del módulo 8 se reorganiza para que el hero comparta fila con las 3 métricas (4
> cards lado a lado en maximizado vía layout grid `1fr 3fr` + `.gh-metrics` interno `repeat(3,1fr)`).
> Las métricas ahora muestran formato `X/Y` (`0/1`, `1/1`,
> `0/1`) con barra de progreso horizontal color-coded al fondo de cada card (ámbar para warn "Contrataciones en proceso",
> verde para ok "Onboarding completados", gris para neutral "Procesos cancelados").
> El `_renderMetric()` reescrito soporta 3 variantes: `{value,total}`, `{value,percent}`,
> `{value}` legacy; la fraction se renderiza pegada al número (`/` sin espacio) en tamaño 0.62em.
> Removido el icono decorativo de las metric cards para coincidir exactamente con la referencia "INDUCCIONES 104/108".
> El hero se compactó (subtitulo redundante removido, padding reducido,
> stat anclado al fondo via `margin-top: auto` + `height: 100%`). En ventana (<900px): colapsa a 1 columna.
> Cache-bust `?v=GH-20260927-metrics-no-icon`. Funcionalidad preservada: 9 vistas intactas, tabs sin cambios,
> backend IPC sin tocar, dark mode via tokens. Bump 0.1.216 → 0.1.217.

> **🆕 v0.1.216 (📦817 — feat(gh-shell): header premium v2 del shell de Gestión Humana):** Migración del
> header del shell del módulo 8 al patrón premium v2 replicado del viewer de Capacitaciones: breadcrumb 3
> niveles (`Inicio › Gestión › Gestión Humana`),
> pill "Empresa activa" dinámica con SVG icono casa + nombre de la empresa,
> fondo `var(--bg-color)` continuo sin bordes (header + tabs + content forman un solo bloque gris claro,
> mismo tono que el resto de la app),
> y removidos los `border-bottom` divisorios para que la franja sea continua.
> **Decisiones del owner explícitas en sesión**: (a) sin botón Volver porque el sidebar ya da navegación; (b)
> sin botón Nueva Contratación porque las vistas individuales lo agregan; (c) sí pill "Empresa activa" porque
> da contexto de la empresa activa al entrar al módulo.
> Funcionalidad preservada: las 9 vistas del shell (Resumen, Dashboard, Contratación, Carpetas,
> Firma electrónica, Afiliaciones, Base de Personal, Vacaciones, Permisos y Estados, Comunicación) intactas.
> Subtítulo dinámico con la empresa (`#gh-subtitle`) sigue funcionando complementado por el pill.
> Dark mode + dark-legacy funcionan vía tokens sin override extra. Bump 0.1.215 → 0.1.216.

> **🆕 v0.1.215 (📦816 — feat(cap): home de Capacitaciones al patrón premium v2 estilo Presupuesto):** Refactor del portal legacy del submódulo 1.2.1 (prefijo `cap-portal__*`,
> tokens `--cp-*` propios,
> logo + volver redundantes) al patrón premium v2 replicado de `pres-home`: header con breadcrumb "Recursos /
> Capacitaciones" + icon chip 🎓 + título "Capacitaciones" + subtítulo + pill "Año Activo" + botón "Volver al
> Menú",
> y 2 main cards (Ver Cronograma con gradient azul + Clonar Cronograma blanca con ícono naranja).
> Las 4 cards placeholder con `alert()` se removieron (solo se mantienen las 2 acciones reales).
> **Bug detectado y corregido durante validación**: las URLs relativas en HTML inyectado vía `fetch + innerHTML` se resuelven desde el documento padre (`index.html`),
> no desde el archivo fetched.
> La primera versión usaba paths `../../../shared/...` válidas para iframe (como Presupuesto) que no funcionan
> acá; se corrigieron a `./shared/...` y `./modules/...` + se agregó `<link>` a `cap-home.css` que se había
> omitido por error.
> **E2E nuevo**: `tests/cap-home-e2e.js` con jsdom (validación estructural sin display): 18/18 DOM + 15/15 CSS
> + 9/9 tokens + 11/11 estilos + callbacks `enterCronograma()` + `cloneCronograma()` + `goBackToModule()` OK.
> Bump 0.1.214 → 0.1.215. Validación visual **revisada por el owner el 2026-10-03**, sin observaciones
> registradas. Dejó de estar pendiente.

> **🆕 v0.1.214 (📦815 — feat(splash): confetti estilo Stripe para el check de bienvenida):** Reemplaza el
> check verde Bootstrap hardcoded (`#28a745`) del `loading-success-icon` por SVG con gradiente
> (`<defs><linearGradient id="kairSuccessGrad">` verde→azul),
> halo pulsante (`<circle r="52">` con `success-halo` 2s ease-out infinite),
> check con stroke gradiente (4.5px round caps) y 6 cuadrados confetti (`rect 6×6`) rotando ±180° mientras vuelan ±42px en 3 colores premium v2 (`--kair-blue`,
> `--kair-green`, `--kair-amber`). ViewBox 52→120 para que respire.
> **Aplicado a AMBOS** overlays (`#kair-loading-success.active` activo + `.kair-transition-success` legado CSS huérfano) por consistencia si el componente se reactiva.
> Tokens nuevos en `:root`: `--kair-blue`, `--kair-green`, `--kair-amber` (reutilizados, antes no existían).
> Si el user pide cambiar colores,
> NO hardcodear — exponer como tokens `--kair-X` en `:root` y consumirlos desde el `stroke`/`fill` del SVG y desde los keyframes CSS.
> Cache-bust `styles.css?v=20260926-confetti-success` + bump 0.1.213 → 0.1.214.
> Validación visual **revisada por el owner el 2026-10-03**, sin observaciones registradas.
> Dejó de estar pendiente.

> **🆕 v0.1.213 (📦814 — feat(inv-ia): prompts del 5 Porqués alineados al dataset v5):** Migración metodología vertical por columna (cada M explica la causa de la MISMA M del nivel anterior).
> Reglas: HERENCIA DE N/A, DETENCIÓN POR CAUSA RAÍZ, CERO CRUCES.
> `_uniform_preguntas` ELIMINADA (existió 1 día, chocaba con v5).
> Secciones del accidente en texto plano (sin asteriscos v4). 144/144 tests OK en `test-hf-llm-canales.js`.
> Bump 0.1.212 → 0.1.213.

> **🆕 v0.1.212 (📦807-812 — feat(notifs) + docs + fixes):** Working tree limpio en `origin/Dev-Pc`.
> **Notificaciones Persistentes (📦807)** operativas en main process con 12 fuentes (1 stub: plan-trabajo),
> detector correos sin fan-out, dedupe multi-ventana, gate fail-closed admin bypass,
> UI con badge en header + toast persistente + tabs Pendientes/Notificaciones; 155/155 tests OK.
> **📦808** sincronización de docs (PRD.md + design_system.md nuevos + corrección README "11→12 fuentes").
> **📦809** fix duplicación correos (1 fila global por thread, company_key=`*`).
> **📦810** GH saneamiento pre-migración. **📦811** shell GH premium + Resumen premium.
> **📦812** fix gráfico Ejecución presupuestal + home Investigación 3.2.2 ancho completo.
> Tests en verde (155/155 + 144/144 + 42/42 + 44/44).

> **🆕 v0.1.212 (📦809 — fix(notifs): duplicación de correos + tabs Pendientes/Notificaciones):** Working tree sin commitear (pendiente autorización).
> **(1) Fix duplicación**: el buzón Gmail es global; antes cada correo se insertaba 1× por empresa con bandeja habilitada (47×5=235 no leídos).
> Ahora **UNA fila global** `company_key='*'` (`GLOBAL_COMPANY`); bridge la incluye siempre en
> listar/getUnreadCount/marcarLeida/marcarTodas; migración one-shot en `_ensureSchema` consolida filas
> existentes; detector sin fan-out (al menos 1 empresa habilitada → 1 entrada por thread).
> **(2) Tabs UI + tamaño estable**: `kair-alerts.js` con `_state.activeTab` + `localStorage['kair-alerts-tab']` (default pendientes),
> tabbar con contadores,
> footer calendario en **ambas** pestañas; CSS `.kair-alerts-popover__tab*` sin `max-height` en notifs-list;
> `_pinPopoverHeight`/`_state.panelMinH` fija `min-height` a la mayor vista (sin salto al conmutar,
> reset al cerrar); cache-bust `20260923-notifs-size`. **Tests 167/167** (bridge 28, service 10, email 7,
> wiring 11, fuentes 52, ui 36, seguridad 23 — era 155). Docs actualizados (CHANGELOG/README/AGENTS/PRD).
> Siguiente commit: 📦809.

> **🆕 v0.1.211 (📦805 — docs(readme): auditoría módulo por módulo):** Actualización del README para reflejar el estado real del repo.
> El README decía "8 módulos / 48 submódulos" cuando la realidad es **9 módulos / 51 submódulos con UI + 16 placeholder en roadmap = 67 declarados en sidebar oficial**.
> Se añadió el Módulo 8 **Gestión Humana** (top-level nuevo en v0.1.191 con 12 vistas: Resumen, Dashboard,
> Contratación, Carpetas, Firma electrónica, Afiliaciones, Base de Personal, Vacaciones, Permisos,
> Comunicación, Documentos, Trabajador Detalle) y se expandieron las tablas de los Módulos 2 (6→13), 3 (8→18),
> 4 (0→11), 5 (0→2), 6 (0→4) y 7 (0→4 vistas) con columna Estado (✅ implementado / 🚧 Roadmap).
> Solo commit `📦805` (172 inserciones / 40 borrados en `README.md`).
> No bumpea package.json porque es solo docs.

> **🆕 v0.1.211 (📦793-804 — feat(premium v2): cierre masivo de migración premium v2 — Peligros + Inspecciones
> + Mantenimiento + Verificación + Mejoramiento):** 12 paquetes en 3 semanas cierran la migración premium v2
> iniciada en v0.1.206.
> **Inspecciones Sistemáticas (4.2.4)** 📦793+796+798 — hub premium con score compuesto + 3 metric cards +
> chart SVG nativo; las 7 vistas funcionales con header premium v7; reconexión a `PROGRAMA DE
> INSPECCIONES.xlsx` real.
> **Identificación de Peligros (4.1.2)** 📦794-795 — bridge IPC + 4 sub-componentes premium v2 con Header System v2,
> donut theme-aware con helpers `tok()`/`palette()`, modo oscuro en los DOS atributos, test de 9 contratos.
> **Mantenimiento Periódico (4.2.5)** 📦797 — header premium con badge-ico + título Manrope + acciones.
> **Home Gestión de Peligros y Riesgos** 📦799 — fix de datos reales (Inspecciones 29/39 con el Excel real de Tempoactiva).
> Causa doble: `refreshStats()` no asignaba `this.peligrosStats` + nombres de campos incompatibles con los puentes.
> **Auditoría Anual (6.1.2)** 📦800 — fix del botón "Nueva auditoría" que abría un modal sin estilo: +432 líneas de CSS con tokens `--aud-*` scoped,
> fachada `openAuditoriaForm`, fix del guard `_clickBound`.
> **Matriz de Control Operacional (7.1.1)** 📦801 — premium v2 + fix del scroll roto del editor (3 causas diagnosticadas: `align-items:start` en `.kair-editor`,
> `min-height:0` faltante, `class="kair-app-main"` huérfana).
> **Verificación** 📦802 — Definición de Indicadores (6.1.1) + Despliegue Estratégico (6.1.3) al premium v2 con Excel real (bridge `indicadores-verificacion-bridge` lee `INDICADORES <año>.xlsx`).
> **Tests 37/37 + 38/38 + 39/39 + 9 OK**. **📦803** — 7 skills de calidad/testing instaladas.
> **📦804** — normalización de EOL en 211 archivos (CRLF↔LF, sin cambios de contenido).
> **Sistema de notificaciones persistentes** (📦807-808 commiteado): 3 archivos nuevos (`notifications-{bridge,service,email}.js`) + 4 tests,
> spec+plan en `docs/superpowers/2026-09-22-notificaciones-persistentes-*`.

> **🆕 v0.1.210 (📦796-798 — feat(inspecciones 4.2.4): reconexión a `PROGRAMA DE INSPECCIONES.xlsx` real):** Tras la migración premium v2 (📦793-796),
> se reconectó el módulo 4.2.4 Inspecciones al Excel real de la empresa (conexión que existió en 📦332/338 y quedó desactivada en la reconstrucción 📦500).
> Detección de encabezados de mes **por texto** (Ene…Dic), códigos `p`=programado / `c`=cumplido,
> respaldo automático en `backup/` antes de cada escritura.
> **Lecciones técnicas transferibles del rango 📦793-802**: flex chain obligatorio para scroll interno
> (`display:flex; flex-direction:column; min-height:0` + `flex:1; min-height:0; overflow-y:auto`); dark mode
> con `[data-theme^="dark"]` (cubre dark + dark-legacy); tabla blindada anti-fugas (`min-width:0 !important` +
> `table-layout:fixed` con anchos que suman 100%); modal en `<body>` con tokens scoped sobre sí mismo; guard
> de re-bindear (NO usar flags `_clickBound`); datos en la bodega,
> no en el tablero (cada función auxiliar debe persistir su resultado en `this.*`).

> **🆕 v0.1.209 (📦793 — feat(inspecciones 4.2.4): hub premium + 7 vistas funcionales):** Cierre de la migración premium v2 iniciada en v0.1.206 para el módulo 4.2.4.
> **Hub premium**: score compuesto (3 componentes: cumplimiento programa, % cerradas a tiempo,
> % categorías evaluadas) + 3 metric cards (Inspecciones del mes, NC abiertas,
> Próximas a vencer 7d) + chart SVG nativo de distribución por tipo + module grid con flecha.
> **11 clases premium nuevas** scopeadas bajo `.kair-app` + tokens locales + dark cubriendo `dark + dark-legacy` con `[data-theme^="dark"]`.
> Header v7 transparente (sin breadcrumb pills / sin chip empresa / sin divider) + helper `handleSubmoduleClick` obligatorio (patrón aprendido de 📦731/732 donde faltaba).
> Cache-bust `20260918-premium-v7-inspecciones`.

> **🆕 v0.1.208 (📦739-790 — feat(ui): migración premium v2 de los submódulos):** Segunda ola del rediseño premium (después de los homes de módulo,
> 📦730-738). Se migraron al dialecto **premium v2** todos los submódulos con UI propia,
> usando la paleta canónica de `shared/kair-design-tokens.css` (azul `#2057b8`, tinta `#14213d`,
> muted `#748096`, borde `#e8ebee`, canvas `#fbfcfb`, DM Sans + Manrope,
> radios 20/12) y el **Header System v2** (breadcrumb + icon chip + título Manrope + tabs con subrayado).
> Se extrajo el dialecto compartido a `shared/kair-premium.css` (📦749) y se documentó el playbook de migración en `AGENTS.md`.
> **Submódulos**: Inducciones (gráficos SVG nativos), Capacitaciones, Presupuesto,
> COPASST/Comité de Convivencia, Configuración (capa scoped `.kair-config` + remapeo de tokens),
> Bandeja Integrada (premium + firma con imagen CID + toolbar compacta + paginación),
> Dashboard principal (piloto), Archivo y Retención, Evaluación Inicial del SG-SST,
> Evaluaciones Médicas Ocupacionales (certificados persistidos), Rendición de Cuentas,
> 2.9.1 Identificación de Bienes, 2.10.1 Evaluación y Selección, 3.1.3 Perfil de Cargo y Profesiograma,
> 3.2.1 Reportes de Accidentes (FURAT), 2.11.1 Gestión del Cambio (marcado embebido),
> 3.1.6 Restricciones/Remisiones (flujo completo de 3 pasos con vista previa del informe y cancelación,
> Control con filas vacías/encabezados repetidos del Excel filtrados y nueva sección de Estadísticas con KPIs
> + 6 gráficos) y 3.2.2 Investigación de Accidentes e Incidentes (las 3 vistas + fix de la fuga global de
> `investigacion-accidentes-view.css` + ancho completo + lista en 2 columnas en maximizada) y 3.2.3 Registro y
> Análisis Estadístico (Header System v2 + scoping total del CSS,
> se quitaron las clases globales `.k-section-card`/`.header-back-btn`,
> + modo oscuro en los dos atributos + los 9 gráficos Chart.js con colores de tema) y 3.3.1 Frecuencia de la
> Accidentalidad (tokens propios `--freq-*` scoped — se quitó el `:root` + `*` + `body` GLOBALES que pisaban
> tokens y márgenes de toda la app — + 139 selectores scopados + el gráfico SVG leyendo la paleta con `tok()`
> + gráfico y tabla en paralelo con anchos de columna fijos y blindados contra `min-width` ajenos + filas de
> 35px + gráfico a todo el alto + los 12 meses en una fila en maximizada) y 3.3.2 Severidad de la
> Accidentalidad (tokens propios `--sev-*` scoped + Header System v2 + 125 selectores scopados + tabla
> blindada con 7 anchos fijos + gráfico SVG leyendo la paleta + wrapper `.sev-duo` en paralelo + código muerto
> eliminado + renderer.js parcheado con TOKEN + cache-bust en 2 niveles + test 21/21) y 3.3.3 Índice de
> Mortalidad (tokens propios `--mort-*` scoped + Header System v2 + tabla blindada con 7 anchos fijos +
> Chart.js theme-aware con gradientes dark/light + `tok()`/`palette()` en
> getStatusBadge/getValueColor/renderizar/renderizarTabla + resize handler con cleanup + código muerto
> eliminado + renderer.js parcheado con TOKEN + cache-bust en 2 niveles + **gráfico y tabla en paralelo en
> maximizada** (`📦786-fix`) + test 46/46) y 3.3.4 Prevalencia de Enfermedad Laboral (tokens propios
> `--prev-*` scoped + Header System v2 + tabla blindada con 6 anchos fijos que suman 100% + Chart.js
> theme-aware + `tok()`/`palette()` en
> getStatusBadge/getValueColor/renderizar/renderizarTabla/renderFallbackChart + resize handler con cleanup +
> iconos SVG inline (se quitó el CDN de Bootstrap Icons) + código muerto eliminado + renderer.js parcheado con
> TOKEN + cache-bust en 2 niveles + **gráfico y tabla en paralelo en maximizada** (`.prev-duo`) + test 46/46)
> y 3.3.5 Incidencia de Enfermedad Laboral (módulo hermano de Prevalencia generado con renombres
> case-sensitive + tokens `--inc-*` scoped + Header System v2 + tabla blindada con 6 anchos fijos + Chart.js
> theme-aware + `tok()`/`palette()` + resize con cleanup + estilos del error que la hoja vieja no definía +
> **gráfico y tabla en paralelo** (`.inc-duo`) + test 46/46).
> **Modo oscuro** cubierto en los DOS atributos (`data-theme="dark"` y `dark-legacy`).
> **Limpieza**: decenas de archivos muertos y código huérfano eliminados (p. ej.
> `restricciones-medicas-logic.js` pasó de ~60 KB a ~19 KB; Gestión del Cambio de 6 archivos a 1 par CSS+JS).
> **Docs**: `AGENTS.md` con el playbook + specs técnicas ST-01 a ST-08 (📦750).
> **Versión**: `package.json` en 0.1.208. Ver `CHANGELOG.md` [0.1.208] y `AGENTS.md` para el detalle.

> **🆕 v0.1.191 (📦767 + fix — feat(gh): Ciclo Laboral 1.0 cerrado en Gestión Humana):** Cierra el ciclo laboral completo de un bp en el submódulo de Base Personal,
> con reglas arquitectónicas estrictas para evitar regresiones en el bypass que producía bp con `estado=retirado` sin `fecha_retiro` ni evento RETIRO.
> **Componentes cerrados** (10 commits en cadena 1.0-B → 1.0-G.2.1,
> todos en `origin/Dev-Pc`): **(1.0-B) barrera backend** — `_handlerCreateContratacion` y `_handlerMarcarPaso`
> detectan bp retirado y devuelven `recontratacionRequerida: true` o `RECONTRATACION_REQUERIDA`.
> **(1.0-C) limpiar fecha_retiro al reactivar** — `_handlerCambiarEstado` setea `fecha_retiro=NULL` en transición `retirado → activo`.
> **(1.0-D-1) tabla `gh_eventos_personal`** — nueva tabla con 12 columnas, 4 CHECK constraints, 4 índices,
> 2 FKs, prefijo `ev-` para IDs.
> Triggers transaccionales en `_handlerCambiarEstado` insertan evento RETIRO/REINGRESO en la misma transacción que el UPDATE del bp (atomicidad COMMIT/ROLLBACK).
> **(1.0-D-2) recontratación atómica** — `gh:recontratar-personal` crea CT + reactiva bp + inserta evento RECONTRATACION en una sola tx; valida que `cedula` del form coincida con la del bp.
> **(1.0-E) refactor + frontend modal "¿Recontratar?"** — `gh:recontratar-personal` ahora exige
> `contratacionData` (objeto); modal en `contratacion/index.js` con 4 acciones (Reingresar / Recontratar /
> Corregir cédula / Cancelar).
> **(1.0-F-1) soft delete puro** — `gh:delete-personal` solo `activo=0`,
> NO toca `estado` ni `fecha_retiro` ni inserta evento; rechaza bp activo con `BP_NOT_RETIRED`; frontend cambia "Eliminar" por "Ocultar".
> **(1.0-G) tests E2E integrales** — `test-gestion-humana-bridge-e2e.js` con 11 escenarios y 109 asserts (RETIRO con evento,
> REINGRESO, RECONTRATACION atómico, ROLLBACK ante CEDULA_MISMATCH, BP_DELETED al recontratar bp oculto,
> aislamiento de kair.db, las 3 fechas distintas).
> **(1.0-G.2) cerrar bypass `gh:update-personal`** (CRÍTICO) — `_handlerUpdatePersonal` rechaza
> `estado/fechaRetiro/fechaIngreso` con `PROTECTED_FIELD` (rollback atómico en payload mixto);
> `_handlerCreatePersonal` rechaza `fechaRetiro`; `gh:import-personal` con `CASE WHEN` estricto (no pisa
> `fecha_retiro` de bp existente,
> completa `fecha_ingreso` solo si NULL,
> preserva `estado` retirado); frontend borra `_openEditModal` (código muerto),
> `_saveDetailEdit` filtra `PROTECTED_FIELDS`,
> tab "Datos Laborales" muestra los 3 campos read-only (sin `data-view` para que se vean en View y Edit),
> botones "Retirar trabajador" / "Reingresar" en la sección Estado llaman a `ghCambiarEstado`.
> **(1.0-G.2.1) fix visual** — botón Reingresar/Retirar con estilo badge `bp-badge bp-badge--muted` (mismo gris que "Retirado") + `cursor:pointer` + `border:none` inline.
> Sin CSS nuevo.
> **Regla arquitectónica** (no violar en futuras sesiones de AI): `gh:cambiar-estado` es la **única autoridad** para RETIRO/REINGRESO.
> `gh:recontratar-personal` es la **única autoridad** para RECONTRATACION.
> `gh:update-personal` SOLO puede modificar datos personales/administrativos (nombres, cargo, salario,
> teléfono, email, dirección, banco).
> Está **terminantemente prohibido** usar `gh:update-personal` para `estado`,
> `fechaRetiro` o `fechaIngreso` — el bridge rechaza con `PROTECTED_FIELD` y rollback atómico.
> **`gh:create-personal` rechaza `fechaRetiro`** (un bp nuevo no puede nacer con fecha de retiro).
> **`gh:import-personal` (update) NUNCA puede pisar `fecha_retiro` ni el `estado` retirado de un bp
> existente** (solo completa `fecha_ingreso` cuando está NULL; cualquier inconsistencia entre Excel y BD se
> reporta como warning sin abortar).
> **Tests E2E** (153 asserts): 109 originales + 28 nuevos (T12-T19 protección update-personal + rollback) + 16 nuevos (T20-T25 política estricta de import).
> **Auditoría G.2.2** (pre-push) confirmó 0 regresiones nuevas,
> 514 OK / 2 FAIL preexistentes (verificados contra backup pre-G.2).
> **Auditoría manual M1-M5** del user: el flujo Retirar → Reingreso quedó correctamente persistido con 1 evento RETIRO + 1 evento REINGRESO en `bp-mthtoza2-owsv` (CC 1111111111).
> **kair.db**: 765 bp (139 activos + 626 retirados), 0 inconsistencias, 0 estados imposibles.
> **BP de evidencia del bypass** (`bp-mthobzc0-uvkk`, CC 9999999999) preservado como registro histórico.
> **Cambios totales**: 11 commits en cadena 1.0-B → 1.0-G.2.1; 5 archivos productivos modificados (`gestion-humana-bridge.js`,
> `gestion-humana-schema-sql.js`, 2 tests,
> `base-personal/index.js`); ~570 insertions / ~50 deletions; 0 cambios a `firma-service` (intacto).
> **Próximo paso**: si todo OK, se libera v0.1.191 con re-build del instalador.
> Pendiente decisión sobre `bp-mthobzc0-uvkk` (restaurar / ocultar / dejar como prueba de M1-M5).

> **🆕 v0.1.188 (📦707-fix25 — fix(icons): AUMID + extraResources + path del .ico):** Fix urgente.
> El release v0.1.187 tenía el .ico regenerado (fill 90%) pero faltaban 3 fixes que el user "deshice manualmente" antes del release.
> **Causa raíz**: (1) sin AUMID (taskbar mostraba ícono genérico),
> (2) .ico empaquetado en el asar (shortcut del escritorio no encontraba el ícono),
> (3) path incorrecto en installer.nsh (apuntaba a `$INSTDIR\assets\...` que no existe en disco).
> **Cambios (3 archivos,
> +20/-3 líneas)**: (1) `main.js` — `app.setAppUserModelId('com.jrfsoluciones.sgsst')` en 3 lugares (al `require`,
> en los 2 `whenReady`).
> (2) `package.json` — nueva entrada en `build.extraResources` que copia `assets/K+AIR-multires.ico` → `resources/assets/K+AIR-multires.ico` (FUERA del asar).
> (3) `installer.nsh` (líneas 42 y 45) — los 2 `CreateShortcut` ahora apuntan a `$INSTDIR\resources\assets\K+AIR-multires.ico` (donde está el ícono realmente).
> Bump 0.1.187 → 0.1.188.
> **Resultado**: la próxima instalación tendrá logo K+AIR en el .lnk del escritorio y en la taskbar.
> **El fix solo aplica a instalaciones nuevas/reinstaladas** — la instalación actual del user (v0.1.187) sigue rota hasta que reinstale.
> **NO pusheado** — esperando OK del user para commit + re-build + reemplazar release v0.1.187 (o crear v0.1.188).

> **🆕 v0.1.187 (📦707 — feat(icons): regenerar K+AIR-multires.ico con fill 90%):** El ícono de la esquina de la ventana,
> de la taskbar y del shortcut del escritorio se veía muy chico (fill 50% original).
> El user pidió subir el tamaño SOLO en el ícono de la ventana,
> sin afectar el resto (splash y header usan el KIAR256.ico separado).
> **Causa**: el `K+AIR-multires.ico` original tenía fill 50% del canvas (logo de 8x8 en canvas de 16x16,
> etc.), lo que dejaba mucho padding transparente. **Cambios (2 archivos,
> +2/-1)**: (1) `assets/K+AIR-multires.ico` regenerado con fill 90% (logo de 14x14 en 16x16, 28x28 en 32x32,
> 43x43 en 48x48, 230x230 en 256x256). Tamaño 49KB → 95KB. (2) `package.json` bump 0.1.186 → 0.1.187.
> **NO se modificó** el `KIAR256.ico` (sigue en su estado original con fill 50%) — se usa en el splash y header de la app,
> que no se ven afectados.
> **Por qué 2 íconos separados**: el proyecto tiene `K+AIR-multires.ico` (7 versiones,
> usado por Windows para ventana/taskbar/shortcut) y `KIAR256.ico` (1 versión, usado internamente por la app).
> Regenerando solo el multires se cumple "subir el tamaño del ícono de la ventana sin afectar al resto".
> **NO pusheado** — esperando OK del user.

> **🆕 v0.1.186 (📦706-fix24 — feat(roles-resp): edición de matriz desde la app):** Feature nuevo.
> El user puede editar las 3 columnas del catálogo de Roles y Responsabilidades (Responsabilidades / Autoridad / Rendición de Cuentas) directamente desde el modal Matriz,
> sin tener que volver al Excel G-OD-006. **Causa**: antes el modal era solo lectura.
> Para ajustar el contenido había que modificar el Excel y reimportar. **Cambios (6 archivos,
> +200 líneas)**: (1) `main/roles-responsabilidades-bridge.js` (+50) — Handler nuevo `_handlerActualizarMatriz({id,
> responsabilidades, autoridad, rendicion_cuentas})` con validación estricta (id requerido,
> las 3 columnas requeridas, verifica que el rol exista con SELECT antes del UPDATE, strings vacíos → NULL).
> Registra `ipcMain.handle('roles-resp:catalogo-matriz-actualizar', ...)`.
> NO permite editar nombre/código/base legal (solo las 3 columnas).
> (2) `preload.js` (+2) — API `rolesResp.actualizarMatriz`.
> (3) `roles-responsabilidades-logic.js` (+4) — Case del nuevo handler.
> (4) `roles-responsabilidades-view.html` (+8) — Footer lectura con botón "✏️ Editar" entre "Asignar persona" y "Cerrar".
> Footer edición (hidden por default) con "💾 Guardar cambios" + "Cancelar".
> (5) `roles-responsabilidades-view.css` (+20) — Estilos `.kair-rr-textarea` (resize vertical,
> focus con box-shadow azul) y `.kair-rr-textarea-wrap` (fondo amarillo + dashed border para diferenciar visualmente el modo edición).
> (6) `roles-responsabilidades-viewer.js` (+115) — `rrState.matrizEditMode` nuevo.
> Funciones `_entrarModoEdicionMatriz` (reemplaza los 3 divs por textareas envueltas en wrap amarillo,
> focus al primer textarea),
> `_salirModoEdicionMatriz` (revierte los textareas a divs con los valores del state, descarta cambios),
> `_guardarMatriz` (llama al bridge, deshabilita botones, recarga el catálogo,
> vuelve a modo lectura con datos nuevos, toast de éxito/error),
> helpers `_reemplazarPPorTextarea` / `_reemplazarTextareaPorDiv`.
> `abrirModalMatriz` refactorizado para usar `_renderModalMatrizLectura` y resetear a modo lectura.
> `cerrarModalMatriz` ahora también sale del modo edición si quedó activo.
> Listeners de los 3 botones nuevos (`btnMatrizEditar`, `btnMatrizCancelar`, `btnMatrizGuardar`).
> **Decisiones del user**: (1) solo las 3 columnas editables (no nombre/código/base legal); (2) sin versionado — sobreescribe directo,
> sin tabla de historial.
> **Tests**: 8 tests aislados del handler con Node + better-sqlite3 (test-fix24-bridge.js): actualización válida,
> validación de id faltante, validación de campo faltante, NOT_FOUND de id inexistente, strings vacíos → NULL,
> nombre/codigo NO se modifican aunque vengan en el payload, payload null rechazado,
> SQL injection se guarda literal y la tabla sigue existiendo (prepared statements).
> **NO commiteado** — esperando OK del user.

> **🆕 v0.1.186b (📦706-fix24b — refactor(roles-resp): scroll solo debajo de cumplimiento):** Ajuste de UI.
> Cuando hay muchas filas en Matriz o Divulgación, todo el documento scrolleaba (incluyendo el header,
> los tabs y el banner de cumplimiento). El user pidió que el scroll estuviera SOLO debajo del banner,
> sin afectar la zona fija. **Causa**: el body tenía `min-height: 100vh` y el root crecía con el contenido.
> El browser agregaba scroll a nivel del documento. **Cambios (2 archivos,
> +20 líneas)**: (1) `roles-responsabilidades-view.html` (+4) — Wrapper `<div class="kair-rr-sections-scroll">` agregado después del banner y antes de `</main>`.
> Envuelve las 2 secciones (Matriz y Divulgación).
> (2) `roles-responsabilidades-view.css` (+16) — `body { height: 100vh; overflow: hidden }` (en lugar de solo font-family).
> `root { height: 100% }` (en lugar de `min-height: 100vh`).
> `main.panelGestion` ahora es `flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column`.
> `.kair-rr-banner { flex-shrink: 0 }` para que no se comprima.
> Nuevo `.kair-rr-sections-scroll { flex: 1; min-height: 0; overflow-y: auto; padding-right: 4px; display: flex; flex-direction: column; gap: 20px }`.
> **Truco flexbox**: `min-height: 0` es OBLIGATORIO en los `flex children` con `overflow-y: auto` (CSS spec: por default `min-height: auto` impide la compresión).
> Sin esto, el wrapper no scrollea y se sale del viewport.
> **Resultado**: header + tabs + banner quedan fijos arriba,
> y SOLO el área de las 2 secciones (Matriz + Divulgación) scrollea internamente.

> **🆕 v0.1.185 (📦706-fix23 — refactor(roles-resp): unificar dropzones origen y destino):** El user pidió que
> ambos dropzones del modal "Subir soporte" tuvieran el mismo tamaño y estilo para no desentonar.
> **Causa**: el destino usaba un variant `--folder` con colores diferentes (lila/azul) y se veía más pequeño.
> **Cambios (2 archivos,
> +10 líneas)**: (1) `roles-responsabilidades-view.css` — Quitada la clase `.kair-rr-dropzone--folder`.
> Unificado el estilo: ambos dropzones usan `.kair-rr-dropzone` con `min-height: 110px`,
> `display: flex; flex-direction: column; align-items: center; justify-content: center`.
> Cuando tienen contenido (`has-file` o `has-folder`), ambos se ven exactamente igual (verde con check).
> (2) `roles-responsabilidades-view.html` — Quitada la clase `kair-rr-dropzone--folder` y el `style="padding: 16px 8px"` inline del destino (y del origen,
> para que el CSS sea la única fuente).

> **🆕 v0.1.184 (📦706-fix22 — refactor(roles-resp): modal de confirmación custom):** Reemplazo del
> `confirm()` nativo del navegador en `eliminarDivulgacion` por un modal custom consistente con el resto de la
> UI.
> **Causa**: el `confirm()` nativo tiene un dialog feo, sin styling, y rompe la consistencia visual.
> **Cambios (3 archivos,
> +80 líneas)**: (1) `roles-responsabilidades-view.html` — Modal `#modalConfirm` con 2 botones (Cancelar/Confirmar) y footer informativo.
> (2) `roles-responsabilidades-view.css` — Estilos `.kair-rr-btn--danger` (rojo #dc2626 con hover/active).
> (3) `roles-responsabilidades-viewer.js` — Función `_showConfirm(title, message,
> options)` que retorna `Promise<boolean>`. API: `acceptText` (default "Confirmar"),
> `acceptIcon` (default bi-check-lg), `variant` (danger o primary).
> Función `_hideConfirm(accepted)` que resuelve la Promise y oculta el modal.
> Listeners agregados en `setupModalEvents`.
> Refactor de `eliminarDivulgacion` para usar `_showConfirm` con variant danger + ícono bi-trash3 + acceptText Eliminar.
> Toast de éxito "✅ Divulgación eliminada" después de eliminar.
> Fallback a `window.confirm()` si el modal no existe (init temprano).

> **🆕 v0.1.183 (📦706-fix21 — refactor(roles-resp): toast notifications):** Reemplazo de los 17 `alert()` nativos por un sistema de toast moderno (mismo patrón que 6.1.2 Política).
> **Causa**: los alerts bloquean la UI, son feos y rompen el flujo de trabajo. **Cambios (3 archivos,
> +95 líneas)**: (1) `roles-responsabilidades-view.html` — Container `#kToastContainer` antes del cierre del body.
> (2) `roles-responsabilidades-view.css` — Estilos `.kair-toast-container` y `.kair-toast` con animación slide-in/out desde la derecha,
> 4 tipos (success/error/warning/info) con colores y íconos.
> (3) `roles-responsabilidades-viewer.js` — Función `_showToast(message, type, duration)` con API simple,
> soporta HTML básico (`<strong>`, `<code>`, `<br>`), 4 tipos.
> Los 17 `alert()` fueron reemplazados 1-a-1 (validaciones → warning, errores → error con 5s,
> éxitos con paths → success con 6s, mensajes largos con HTML). `confirm()` se mantiene nativo.
> Si el container no existe (init temprano), cae a `console.log`.

> **🆕 v0.1.182 (📦706-fix20 — feat(roles-resp): carpetas automáticas por trabajador):** Feature nuevo.
> Al hacer click en "Guardar" en el modal "Añadir trabajador para divulgación",
> la app crea automáticamente la carpeta `{raíz_empresa}/1.
> Recursos/1.1.2 Roles y Responsabilidades/[Cédula] Nombre/` donde se guardarán los PDFs de soporte.
> **Causa**: Decreto 1072 art. 2.2.4.6.8 requiere preservar evidencia por trabajador. **Cambios (4 archivos,
> +130 líneas)**: (1) `main/roles-responsabilidades-bridge.js` (+90) — Helpers `_crearCarpetaTrabajador` y `_resolverPathCarpetaTrabajador` (leen `config.json` para obtener ruta raíz,
> sanitizan el nombre, crean la carpeta con `fs.mkdirSync` recursive).
> `_handlerUpsertDivulgacion` extendido para crear la carpeta cuando se crea divulgación nueva y devolver `carpetaPath` en la respuesta.
> Handler nuevo `_handlerResolverCarpetaTrabajador` para que el modal Subir consulte el destino default sin crear carpetas vacías.
> `_app` inyectada al bridge.
> (2) `roles-responsabilidades-viewer.js` (+30) — `guardarTrabajador()` muestra el path creado en un alert.
> `subirSoporte()` resuelve la carpeta del trabajador via bridge y la usa como destino default (antes era Desktop).
> (3) `preload.js` (+2) — API `resolverCarpetaTrabajador`.
> (4) `roles-responsabilidades-logic.js` (+3) — Case del nuevo handler en el proxy.
> **Limpieza previa**: se borraron 5 divulgaciones y 4 documentos legacy de Tempoactiva (backup en `kair.db.backup-pre-fix20`).
> El user debe borrar manualmente los PDFs viejos sueltos en `1.1.2 Roles y Responsabilidades/` antes de empezar.
> **No hay cambios de schema ni de sync multipc** (las APIs de sync siguen igual).
> Si la creación de carpeta falla, el upsert igual tiene éxito (se reporta `carpetaError` en la respuesta,
> pero la divulgación queda guardada).

> **🆕 v0.1.181 (📦706-fix19 — refactor(roles-resp): quitar tab "Documentos de soporte"):** Cleanup del v0.1.180.
> El tab "Documentos de soporte" quedó redundante porque el modal "Documentos del trabajador" ya lista TODOS los PDFs del trabajador con cards visuales (border-left de color por estado).
> **Cambios (3 archivos,
> ~100 líneas eliminadas)**: (1) `roles-responsabilidades-view.html` — Quitados `#tabDocumentos` y `#panelDocumentos` (27 líneas).
> (2) `roles-responsabilidades-viewer.js` — Quitada `renderTablaSoportes()` (50 líneas), listener del tab,
> carga inicial de `rrState.documentos`, estado `documentos` del state.
> (3) `roles-responsabilidades-view.css` — Quitados `.kair-rr-doc-icon` y `.kair-rr-doc-icon__name` (23 líneas,
> usados solo en el tab eliminado). **Mantenidos**: bridge `_handlerListarDocumentosDivulgacion`,
> API `listarDocumentosDivulgacion` en preload,
> y case en logic — todo se sigue usando para cargar PDFs cuando se abre el modal.
> **No hay cambios de BD ni de schema, solo UI**.
> El badge "+N anteriores" sigue funcionando porque usa `d.documento_count` del bridge (cuenta por persona desde el fix18),
> no de `rrState.documentos`.

> **🆕 v0.1.180 (📦706-fix18 — feat(roles-resp): 1 fila por persona + modal de selección de PDFs):** Refactor
> del flujo multi-documento del v0.1.179 para resolver el bug que creaba una nueva divulgación cada vez que se
> subía un PDF del mismo trabajador.
> **Causa raíz**: bug del UPDATE en `_handlerUpsertDivulgacion` (9 values para 8 placeholders) + regla de
> `crearNueva = true` por default al subir un PDF → 2+ divulgaciones vigentes para la misma persona.
> **Cambios (5 archivos,
> ~400 líneas)**: (1) `main/roles-responsabilidades-bridge.js` — Regla simplificada: subir un PDF del mismo
> `persona_cedula` (sin tildar "Es nueva contratación") SIEMPRE actualiza la divulgación vigente,
> no crea una nueva. Solo se crea nueva con tilde explícito o si NO hay divulgación previa.
> Quitada la detección automática de `cargoCambio`. Bug del UPDATE corregido.
> Migración one-shot nueva `_consolidarDivulgacionesDuplicadas` archiva las divulgaciones viejas cuando hay duplicados.
> (2) `roles-responsabilidades-viewer.js` — `renderTablaDivulgacion` agrupa por `persona_cedula` y muestra 1 fila por persona.
> `abrirModalDocumentosTrabajador` pasa `personaCedula` al backend para listar TODOS los PDFs del trabajador.
> `renderModalDocumentos` rediseñado desde cero: cards con border-left de color por estado (verde=actual,
> gris=anterior, amarillo=corrección), click en card abre el PDF.
> (3) `roles-responsabilidades-view.html` — Markup del modal reemplazado.
> (4) `roles-responsabilidades-view.css` — Estilos `.kair-rr-doc-card` con estados visuales y scroll interno.
> (5) `main/sync-serializer.js` — Serialización/deserialización extendida con `periodo`,
> `es_nueva_contratacion`,
> `fecha_vigencia_hasta` para que el sync respete la regla "1 fila por persona" entre PCs.

> **🆕 v0.1.179 (📦706 — feat(roles-resp): multi-documento por divulgación + header estandarizado + icon-buttons):** Extensión del 1.1.2 para que una divulgación pueda tener N PDFs (append-only,
> sin perder histórico). **Causa**: el Decreto 1072 art.
> 2.2.4.6.8 requiere preservar la evidencia de divulgación en el tiempo (cambio de cargo, reintegración).
> **Cambios (8 archivos, ~700 líneas nuevas,
> 13 tasks)**: (1) `main/roles-responsabilidades-bridge.js` (+250) — Schema: 3 columnas nuevas en divulgación + tabla nueva `divulgacion_documento` con FK + 3 índices.
> Backfill one-shot de `periodo` con `strftime('%Y', creado_en)`.
> Migración one-shot mueve los `documento_soporte_path` existentes a la tabla nueva (con `es_actual=1`,
> `creado_por='migration-2026-08-14'`).
> 2 handlers nuevos: `divulgacion-documento-listar` (lista todos los PDFs con JOIN a divulgación) y `divulgacion-documento-marcar-actual`.
> **Refactor del upsert** detecta cambio de cargo automáticamente (compara con divulgación vigente del mismo persona_cedula) → archiva la anterior + crea nueva.
> Acepta `esNuevaContratacion`, `esCorreccion`, `fechaDocumento`, `observaciones`.
> Refactor de `_handlerListarDivulgaciones` con subqueries para `documento_count`, `documento_actual_path`,
> `documento_actual_id`. 17 handlers totales.
> (2) `main/sync-serializer.js` (+90) — Nueva entidad `divulgacion_documento` con serialize/deserialize (INSERT OR IGNORE por id,
> validación de FK). (3) `preload.js` (+3 APIs) + `roles-responsabilidades-logic.js` (+2 cases).
> (4) `roles-responsabilidades-viewer.js` (+150) — Refactor de `cargarDatos()` carga `rrState.documentos`.
> `renderTablaDivulgacion()` muestra el doc vigente + badge "+N anteriores" clickeable.
> `renderTablaSoportes()` itera sobre documentos (1 fila por PDF) con badges Vigente/Anterior/Corrección.
> **Modal nuevo "Documentos del trabajador"** con lista de PDFs del trabajador (vigente primero) + Ver/Descargar por fila.
> **Modal Subir soporte** extendido con 2 checkboxes + 1 date + 1 textarea.
> (5) `roles-responsabilidades-view.html` (+30) — nuevo modal + campos extra.
> (6) `roles-responsabilidades-view.css` (+80) — badges + chip + checkbox styles.
> (7) Header estandarizado al patrón 6.1.1 (k-section-card, ícono a la izq, company + divider + back a la der,
> sin sticky). (8) Botones Acciones solo-íconos con tooltip (cuadrados 30x30px, alineados horizontalmente).
> **Patrones cross-project**: schema migration idempotente con PRAGMA + ALTER (auto-corre en próximos deploys); append-only de documentos con `es_actual` flag (último gana como vigente,
> anteriores quedan para auditoría); regla 1 vigente por (empresa,
> persona_cedula) garantizada al archivar la anterior al crear la nueva.

> **🆕 v0.1.178 (📦705 — feat(roles-resp): nueva vista 1.1.2 Roles y Responsabilidades con formato Excel
> G-OD-006 de la empresa + 9 fixes):** Reemplazo completo del file viewer del submódulo 1.1.2 por una vista de
> gestión que cumple con el estándar 1.1.2 de la Resolución 0312 de 2019 y el Decreto 1072 de 2015 art.
> 2.2.4.6.8.
> **Causa**: el file viewer anterior NO satisfacía los requisitos; el informe de auditoría de Tempoactiva 2024 marcó el 1.1.2 como "No cumple".
> El user pidió que la matriz se parezca al formato de su empresa (Excel G-OD-006 "Matriz de Asignación y Documentación Responsabilidades y Rendición de Cuentas",
> REV.02 Enero 2018), 4 columnas: NIVEL / RESPONSABILIDADES / AUTORIDAD / RENDICION DE CUENTAS. **8 archivos,
> ~2900 líneas nuevas, 9 fixes iterativos**: (1) `main/roles-responsabilidades-bridge.js` (NUEVO,
> ~660 líneas) — 14 handlers IPC + schema SQLite con 3 tablas + seed de **8 roles del Excel G-OD-006** (no los
> 9 del Decreto 1072 originales) + 3 file dialogs nativos (origen/destino/descarga) + handler de copia con
> sufijo `(1)`,
> `(2)` si el destino ya existe + `BrowserWindow.fromWebContents()` como parent del dialog (foco correcto) +
> migración de schema idempotente con `PRAGMA table_info` + `ALTER TABLE ADD COLUMN` (auto-corre en próximos
> deploys).
> (2) `preload.js` (+14) — 14 APIs en `window.electronAPI.rolesResp`. (3) `main.js` (+7) — require + register.
> (4) `roles-responsabilidades-view.html` (NUEVO,
> ~250 líneas) — iframe con 2 tabs (Gestión de Roles + Documentos de soporte), banner de cumplimiento,
> matriz de roles con los 8 roles del Excel + estados (vigente/pendiente/N/A),
> **modal Matriz con 4 columnas** (Responsabilidades / Autoridad / Rendición / Base legal),
> matriz de divulgación con captura uno-a-uno, fecha editable,
> **modal "Subir soporte PDF" completo** con drag&drop zone + 2 botones Examinar (origen y destino) + chips visuales con nombre corto + tooltip con ruta completa + botón "Copiar y marcar aceptado",
> **tab Documentos de soporte** con badge de conteo + tabla de PDFs subidos con Ver/Descargar,
> exportar reporte PDF. (5) `roles-responsabilidades-viewer.js` (NUEVO, ~620 líneas).
> (6) `roles-responsabilidades-view.css` (NUEVO, ~470 líneas) — chips, dropzone, badges.
> (7) `roles-responsabilidades-logic.js` (+90) — proxy postMessage para bypassear contextIsolation.
> (8) `renderer.js` (+5) — filtro de ruido en consola para `kair-rr-*`.
> (9) `main/sync-serializer.js` (+140) — sync multipc.
> **8 roles predefinidos del Excel G-OD-006** (reemplazan los 9 del Decreto 1072,
> que se desactivan automáticamente): REPRESENTANTES DE LA ALTA DIRECCION, JEFES DE AREA, TRABAJADORES,
> RESPONSABLE DEL SG SST, VIGIA DE SEGURIDAD Y SALUD EN EL TRABAJO COPASST, COMITÉ DE CONVIVENCIA LABORAL,
> BRIGADA DE EMERGENCIAS, CONTRATISTAS.
> **9 fixes aplicados**: (1) migración idempotente de schema; (2) BD migrada con 8 roles Excel + 9 viejos
> desactivados; (3) bridge IPC via postMessage (bypassea contextIsolation); (4) listener de mensajes en
> `window` (no `window.parent`); (5) funciones abrirModalMatriz/cerrarMatriz que faltaban; (6)
> `process.env.USERNAME` no existe en iframe; (7) prompt() reemplazado por mini-modal con chips; (8) drag&drop
> + examinar en modal Subir soporte; (9) BrowserWindow parent para file dialogs; (10) tab Documentos de
> soporte con Ver/Descargar.
> **Patrones guardados en memoria** (cross-project): iframe + electronAPI requiere inyección manual + polling
> porque el `contextBridge` proxy no se transfiere entre contextos; file dialogs de Electron NECESITAN
> `BrowserWindow.fromWebContents()` como parent o se pierden detrás del modal HTML.
> **Causa**: el file viewer anterior (carpeta con PDFs sueltos) NO satisfacía los requisitos; el propio informe de auditoría de Tempoactiva 2024 marcó el 1.1.2 como "No cumple".
> **Cambios (8 archivos,
> ~2400 líneas nuevas)**: (1) `main/roles-responsabilidades-bridge.js` (NUEVO) — 10 handlers IPC + schema SQLite con 3 tablas (catalogo + asignacion + divulgacion) + seed de 9 roles predefinidos.
> Patrón `registerXxxHandlers(app, deps)`.
> Estado de divulgación **calculado automáticamente** según `documento_soporte_path IS NOT NULL` (aceptado si hay PDF,
> pendiente si no). Reporte PDF con `pdf-lib` (3 páginas: portada + matriz + divulgación).
> (2) `preload.js` (+12) — expone `window.electronAPI.rolesResp` con 10 APIs.
> (3) `main.js` (+7) — require + register del bridge.
> (4) `modules/recursos/roles-responsabilidades/roles-responsabilidades-view.html` (NUEVO) — iframe con 2 tabs (Gestión de Roles + Documentos de soporte),
> banner de cumplimiento con barra de progreso, matriz de roles con 9 roles + estados (vigente/pendiente/N/A),
> matriz de divulgación con captura manual uno-a-uno, fecha editable, modal de asignar/reasignar,
> modal de añadir trabajador, upload de PDF de soporte, exportar reporte PDF con diálogo de guardado.
> (5) `roles-responsabilidades-viewer.js` (NUEVO, ~370 líneas) — toda la lógica de la vista.
> (6) `roles-responsabilidades-view.css` (NUEVO) — namespace `kair-rr-*`.
> (7) `main/sync-serializer.js` (+140) — serialize/deserialize de las 2 tablas por empresa (el catálogo NO se sincroniza — es el mismo para todas las empresas).
> (8) `package.json` — bump 0.1.177 → 0.1.178.
> **Catálogo de 9 roles predefinidos** (basado en Decreto 1072 art. 2.2.4.6.8): Representante Legal,
> Responsable del SG-SST, COPASST (si >10), Comité de Convivencia (si >10), Brigadas de Emergencia,
> Auditor Interno, Trabajadores en General, Encargado SG-SST ante la ARL, Supervisor de Seguridad y Salud.
> Los roles predefinidos NO se pueden eliminar (solo desactivar), pero sí editar.
> CRUD completo para roles personalizados.

> **🆕 v0.1.177 (📦704 — feat(ui): abreviaciones de títulos de módulos en el tablero principal):** El user
> pidió que los títulos de los 7 módulos del tablero principal se vieran abreviados para que entren todos en
> una sola fila.
> Los títulos largos (`Gestión Integral`, `Gestión de la Salud`, `Gestión de Peligros y Riesgos`,
> `Gestión de Amenazas`) se cortaban con ellipsis o bajaban a la fila 2 según el ancho de la ventana.
> **Cambios (1 archivo, `renderer.js`)**:
> - **Abreviaciones (campo `shortName` agregado al array `modulesData`)** — el `name` largo se mantiene intacto porque se usa como key lógica en `moduleMap`,
> `moduleTaskMap`, `filterDashboardTasksByModule`, `data-module-name` / `data-module` en handlers,
> y match con el sidebar. Cambiar el `name` directo habría roto toda la lógica de filtrado, badges y match.
> Mapeo: `Recursos` → `Recursos`, `Gestión Integral` → `Gest. Integral`, `Gestión de la Salud` → `Gest Salud`,
> `Gestión de Peligros y Riesgos` → `Gest. Pel. y Riesgos`, `Gestión de Amenazas` → `Gest. Amenazas`,
> `Verificación` → `Verificación`, `Mejoramiento` → `Mejoramiento`.
> El render del `<h4>` ahora muestra `${mod.shortName || mod.name}` con `title="${mod.name}"` para que al hacer hover se vea el nombre completo como tooltip.
> - **Modo ventana** (`@media (max-width: 1199px)`): `min-width: 220px → 135px`, `flex-basis: 220px → 135px`,
> `padding: 6px 10px → 6px 8px`, `h4 font-size: 12px → 11px`, `icon: 24px → 22px`.
> Cálculo: 7 cards × 135 + 6 gaps × 6 = ~981px → entra en ventanas de 1000+px.
> ANTES 4 módulos en fila 1 + 3 en fila 2 → DESPUÉS 7 módulos en 1 sola fila (validado visualmente por el user).
> - **Modo maximizado** (`@media (min-width: 1200px)`): `min-width: 165px → 140px`,
> `flex-basis: 165px → 140px`. Cálculo: 7 cards × 140 + 6 gaps × 12 = ~1052px → entra en maximizado (1200+px).
> ANTES los 7 en 1 fila pero con títulos largos cortados con ellipsis → DESPUÉS los 7 en 1 fila con títulos abreviados completos.
> - **Lo que NO cambió**: el `name` largo sigue siendo el key lógico de filtrado,
> badges y match con el sidebar. El subtitle sigue oculto en ventana y visible en maximizado.
> La lógica de filtrado (`filterDashboardTasksByModule`) sigue funcionando igual.
> - **Nota visual menor**: en ventana, el título `Gest. Pel.
> y Riesgos` puede verse ligeramente truncado con ellipsis si la ventana está cerca del límite.
> Aceptable — el nombre completo se ve en el tooltip al hacer hover. Si se quiere siempre completo,
> próxima iteración puede acortar a `Gest. Peligros` o ajustar más el min-width.

> **🆕 v0.1.176 (🐛 fix(bandeja): cumplido se desmarca solo ~60s después de marcar):** Bug visible del user en la Bandeja Integrada: al marcar un evento de Google Calendar (gcal-*) como cumplido,
> el ✓ aparecía al instante pero desaparecía ~1 minuto después sin que tocara nada.
> La BD SÍ tenía el registro (verificado con sqlite3 directo), el problema era de UI/render.
> **Causa raíz** (descubierta con test E2E con mock del adapter): el adapter del calendario SÍ construye un `cumMap` interno con los IDs `gcal-*` desde la BD y enriquece los eventos de SU lista base,
> **PERO el adapter NO incluye los eventos de Google Calendar en su lista base** — esos llegan al frontend DESPUÉS via `loadEventsFromGoogle()` y se concatenan al array sin enriquecer.
> Resultado: los `gcal-*` quedan con `cumplido: undefined` en `state.events` → `renderBigCalendar()` no muestra el ✓.
> El `autoRefreshInterval` cada 60s reemplaza `state.events = events` y re-triggeriza el bug.
> El ✓ solo se mantenía entre marcar y el primer refresh (60s) porque las líneas 2228-2231 seteaban `ev.cumplido = true` directamente en el `state.events` local.
> **Fix (3 archivos,
> +16/-0)**: (1) `shared/kair-calendar-adapter.js:290` — el adapter ahora expone el `cumMap` en la respuesta (`return { success: true,
> data: merged, cumMap: cumplidosMap }`).
> Backward-compatible: KairCalendar embebido y KairAlerts solo leen `res.data`. Version bump 1.2.0 → 1.3.0.
> (2) `renderer/bandeja-integrada/app.js:1158` (loadEventsFromIPC) — captura `var cumMapFromAdapter = (result && result.cumMap) || {}` después de `adapter.list()`.
> (3) `renderer/bandeja-integrada/app.js:1185-1198` (loadEventsFromIPC) — después de obtener `gcalEvents` via `loadEventsFromGoogle()`,
> los enriquece con `cumplido: true` si su `id` está en el `cumMapFromAdapter`.
> **Fix complementario** del UPSERT que también era parte del problema raíz:
> `eventos-cumplidos-bridge.js:180-186` — el UPSERT ahora incluye `empresa_id = excluded.empresa_id` (antes
> solo actualizaba `cumplido_en` y `nota`,
> así que si el frontend pasaba `empresaId=null` después de un valor real,
> el registro quedaba con `empresa_id=NULL` y la query `WHERE empresa_id = 'X'` nunca matcheaba).
> `eventos-cumplidos-bridge.js:99-122` — migración one-shot en `_ensureSchemaMigrated` que infiere la empresa del prefijo del `evento_id` para los NULLs (`SUBSTR + INSTR`,
> idempotente).
> **`_refreshCumplidosEnCalendario()` huérfano** del 📦694-fix4 ahora se llama desde el handler de marcar cumplido (`app.js:2278-2286`) como defensa en profundidad.
> **Test E2E con mock del adapter** (con los IDs reales de la BD del user): `gcal-5bvf8h8gnv2uikietqj29r8goc → cumplido=true` ✓ y `gcal-65nf5uvbcsmidkb8099j9qi62u → cumplido=true` ✓.
> **Lección guardada en agent memory (cross-project)**: cuando un adapter/componente calcula un enrichment (cumMap,
> colorMap, etc.) para su lista interna,
> EXPONER ese enrichment en la respuesta si hay OTROS consumidores (Google, sync,
> etc.) que también quieren enriquecer. Patrón: `return { success, data,
> derivedMaps }` en vez de `return { success, data }`.

> **🆕 v0.1.175 (📦702 — Permisos de Bandeja Integrada por usuario):** Hasta ahora el iframe de la Bandeja Integrada estaba disponible para todos los usuarios logueados.
> Ahora el admin puede condicionar el acceso desde **Configuración > Gestión de Usuario** con un toggle "Acceso a Bandeja Integrada" al lado del campo Rol.
> **Backend** (`bandeja-integrada-permissions-bridge.js`,
> nuevo): 2 handlers IPC + migración idempotente (`ALTER TABLE users ADD COLUMN bandeja_integrada_enabled
> INTEGER NOT NULL DEFAULT 0`) + admin global SIEMPRE forzado a `enabled: true` + extensión con `userId`
> opcional para que admin pueda ver/modificar el flag de otros users.
> Validaciones: no-admin no puede consultar flags ajenos (`PERMISSION_DENIED`); admin no puede deshabilitar a otro admin (`CANNOT_MODIFY_ADMIN`).
> **Frontend**: `toggleBandejaIntegrada()` chequea permisos antes de abrir el iframe; si no tiene acceso,
> muestra alert 🔒 con instrucciones. Fail-open defensivo (si la API no está disponible, abre por defecto).
> **UI**: nuevo toggle switch estilo iOS en el modal de Gestión de Usuario; si rol=Admin,
> switch prendido+disabled con label "🔒 Siempre habilitado para administradores".
> **Step 5 (visibilidad del botón)**: después del primer commit del feature,
> el botón del sobre en el header seguía visible para users sin acceso.
> Causa raíz doble: (1) la función corría ANTES del login con `authToken=null`; (2) fail-open original dejaba el botón visible.
> Fix: fail-**CLOSED** (oculta cuando no se puede determinar) + re-evaluar después del login/logout.
> Admin global: backend fuerza `enabled: true` → siempre visible. No-admin con flag=0: oculto.
> **Bug fix crítico del bridge**: la firma era `(getDb,
> validateSession)` pero `main.js` la llamaba como `(app, { getDb,
> validateSession })` — la convención del proyecto es `(app, deps)`. Por la firma incorrecta,
> `_validateSession` quedaba como objeto (no función),
> el chequeo `typeof === 'function'` fallaba y el handler retornaba `AUTH_REQUIRED`.
> Síntoma visible: el alert "🔒 No tienes acceso" se mostraba incluso siendo admin.
> Fix de 1 línea efectiva + lección guardada en memoria cross-project.

> **🆕 v0.1.175 (📅 feat(cal-cap): solo mostrar capacitaciones con hora en el calendario):** Hasta ahora el calendario de la Bandeja Integrada mostraba TODAS las capacitaciones con fecha,
> asignándoles 09:00 por default a las que no tenían hora en el sidecar de localStorage — llenaba el calendario de "eventos fantasma" sin horario real.
> Causa: el filtro del backend (`_leerCapacitacionesDeEmpresa` en `main.js`) solo descartaba caps sin fecha,
> no las sin hora. **Fix (3 archivos,
> +44/-5)**: (1) **Backend** `main.js:5377-5380`: nuevo contador `skippedNoHora` + filtro `if (!start || !end) { continue; }` antes del `events.push()`.
> Log mejorado con el nuevo contador.
> (2) **UI del modal** `capacitaciones-view.html:266-284`: input `#trainingHora` removidos `required` y `value="09:00"`.
> Label: "Hora *" → "Hora (opcional)". Help text nuevo.
> Botón nuevo `#clearTrainingHora` con SVG inline de papelera para limpiar la hora con un click.
> (3) **Lógica** `capacitaciones-logic.js:413,
> 252-265`: prefill del modal cambió a `cap.hora || ''` (string vacío si no tiene hora).
> Handler del botón nuevo.
> **Flujo end-to-end** (verificado por el user): cap con hora → aparece en calendario; editar → click 🗑️ →
> input vacío → Actualizar → cap desaparece del calendario (Listado sigue mostrándola con "—").
> **Antes vs después**: ANTES 41 eventos capacitación visibles (todos a 09:00) → DESPUÉS solo los que tienen hora en el sidecar (2 inicialmente).
> **Lo que NO cambió**: el Excel no tiene columna HORA — la hora se persiste en localStorage (`kair-cap-horas`) desde el modal.
> Listado del módulo Capacitaciones sigue mostrando todas. Adapter del calendario no necesitó cambios.
> **Bug latente detectado** (no fix acá): `colDuracion` referenciada pero no definida → `durH` siempre queda en 2h.

> **🆕 v0.1.174 (📦608 — File-viewer: integración completa + 6 fixes críticos):** 9 fixes iterativos al file-viewer.js y a los visualizadores de las 12 secciones (3.1.6,
> 1.1.1, sociodemografica, politica, copasst, comite-convivencia, capacitacion-copasst, afiliacion,
> trabajo-alto-riesgo, roles-responsabilidades, curso-virtual, manual-proveedores).
> Causa raíz triple: (1) `Ve(filename)` del bundle interpreta `#` como fragmento de URL — pasar `type`
> attribute explícito lo soluciona; (2) CSS del panel padre sin `min-height: 0` cortaba el documento —
> `:has(flyfish-file-viewer)` aplica el fix solo cuando hay file-viewer; (3) `!important` del bundle ganaba a
> nuestro `!important` — `setProperty(...,
> 'important')` lo sobrescribe. Regla cross-project guardada en memoria: cuando un hijo tiene `flex: 1`,
> TODOS los ancestros flex hasta el que tiene `height` definido necesitan `min-height: 0` + `overflow: hidden`.

> **🆕 v0.1.173 (📦701-fix12 — Bandeja Integrada: fix reply en Enviados):** Al abrir un correo de Enviados y click en "Responder" o "Responder a todos",
> el campo "Para" mostraba un chip con el email del propio usuario (visible como "m" o el primer carácter porque el chip tiene `max-width: 180px` con ellipsis).
> **Causa raíz**: `openComposeModal()` usaba `mail.senderEmail || mail.sender` para el "To",
> pero en Enviados `senderEmail` es el email del PROPIO user, no el destinatario original.
> **Fix**: usar `getMailDisplayContact(mail)` que ya manejaba este caso correctamente (línea 301) — en SENT retorna el destinatario original,
> en INBOX retorna el remitente. Reply all también arreglado (antes podía incluir tu propio email en CC).

> **🆕 v0.1.172 (📦701-fix10 — Scroll INTERNO en los home de módulos principales):** En modo ventana,
> el home de un módulo (widgets + charts + lista de submódulos) puede no caber en el viewport.
> **Fix de 2 capas con CSS puro** (sin tocar JS): (1) contenedor padre (`.module-content-area` +
> `.main-canvas`) tiene `overflow: hidden` — sin scrollbar externa; (2) contenedor del home
> (`.gestion-integral-home`,
> etc.) tiene `overflow-y: auto` con `scrollbar-width: thin` y `scrollbar-color` semi-transparente — scrollbar INTERNA de ~8px dentro del home.
> Cubre los 7 módulos principales (4 clases de home). Iteración: primero probé reducir tamaños (rechazado),
> después scroll en padre (traía scrollbar externa de vuelta),
> final fue `hidden` en padre + `auto` fino en home.

> **🆕 v0.1.171 (📦701-fix9 — Footer minimalista: solo en pantalla de inicio,
> blanco sobre Vanta):** El footer negro con copyright y versión se quitó de la app principal y de la Bandeja Integrada para ganar espacio vertical (~25px en cada vista).
> Ahora solo aparece en la pantalla de inicio (splash + login + selección de empresa) flotando sobre el Vanta con texto blanco.
> **Implementación con CSS puro** usando `:has()` (selector moderno soportado en Electron 37 / Chromium 118+): `#app-footer { display: none !important; }` por defecto,
> `#app:has(.vanta-fullscreen) #app-footer { display: flex; position: fixed; bottom: 0; ...
> }` cuando hay Vanta con fondo transparente y texto blanco.
> El mismo patrón se aplicó al footer de la Bandeja Integrada (`.kair-footer { display: none !important; }`).
> **Bonus** — el bug oculto que se arregló: el selector original `.vanta-fullscreen #app-footer { display:
> none; }` NUNCA funcionó porque `vanta-fullscreen` se aplica a `.main-container` (sibling del footer,
> no ancestro). La regla con `:has()` sí matchea porque `#app` es el ancestro común.
> **Trade-off**: el dot de updates del footer desaparece; sigue accesible desde Configuración > Acerca de la App.

> **🆕 v0.1.170 (📦701-fix8 — Seguimiento Incapacidades: fix cédula display vs BD):** Fix regresión crítica.
> Al reabrir un caso existente de seguimiento de incapacidades,
> la cédula llegaba al bridge con formato de display (`1,044,392,755`) pero en la BD está sin formato (`1044392755`).
> La query `WHERE cedula = '1,044,392,755'` retornaba 0 filas,
> el código pensaba que no había caso y abría panel para caso nuevo (vacío).
> **Fix defense in depth en 2 capas**: (1) renderer normaliza antes de enviar al bridge con `.replace(/,/g,
> '').replace(/\./g,
> '').trim()`; (2) bridge también normaliza dentro del handler para proteger a cualquier otro caller.
> **Lección guardada en memoria**: cualquier query de BD que reciba cédulas/documentos desde un input de usuario o campo display SIEMPRE debe normalizar a la entrada.

> **🆕 v0.1.169 (📦701+fix6+fix7 — Informe PRI: casos de BD incluidos + timezone fix):** El handler
> `get-pri-seguimiento-data` solo leía casos del Excel legacy (PRI.xlsx) → los casos guardados en SQLite (vía
> el flujo nuevo de seguimiento de incapacidades) NO aparecían en el informe.
> **Fix**: el handler ahora consulta `seguimiento_incapacidad_caso WHERE empresa_id = ?` y `seguimiento_incapacidad_registro WHERE caso_id = ?` para incluir tanto el caso como sus seguimientos,
> mapea a las 173 columnas del Excel (convención fecha en `colIdx[seguimiento N]`,
> descripción en `colIdx + 1` columna adyacente sin header propio) y los inserta al final de `result.rows` evitando duplicados por cédula normalizada.
> **Bonus**: fix de timezone en `formatDate` del informe (`new Date("2026-04-01")` se interpretaba como UTC midnight → mostraba día anterior en Colombia UTC-5,
> ahora detecta YYYY-MM-DD puro y agrega `T00:00:00` para medianoche local).
> **Bonus 2**: `determinarEstadoCaso` ahora considera el caso de BD (LORAINNE pasa de "Sin Iniciar" a "En Seguimiento").

> **🆕 v0.1.168 (📦701+705+706+fix5 — Seguimiento Incapacidades: bug fixes críticos):** Resuelve múltiples bugs introducidos en v0.1.166/v0.1.167 en el flujo de seguimiento en SQLite.
> **El más grave (📦701-fix3)**: schema de `seguimiento_incapacidad_caso` tenía 2 columnas duplicadas
> (`origen_dx2` y `origen_dx3`) en las secciones Incapacidad y Calificación — SQLite rechazaba `CREATE TABLE`
> con `duplicate column name: origen_dx2` y el try/catch silenciaba el error → las tablas NUNCA se creaban →
> cada guardar salía con `no such table`.
> Fix: renombrar columnas de Calificación a `origen_dx_calificada{1..4}` (más semántico).
> **📦701-fix4**: al reabrir caso existente se abría panel vacío (buscaba en Excel legacy, no en BD).
> Fix: nuevo handler `buscarPorCedula` + búsqueda en SQLite primero.
> **📦706-fix2**: error "[object Object]" al guardar (objeto error concatenado a string).
> Fix: extracción defensiva con 4 paths + try/catch para circular refs.
> **📦701-fix5**: tabla de seguimiento no se actualizaba con seguimientos nuevos.
> Fix: `calcularPorcentajeAvance` toma el MÁX entre Excel y BD.
> **Otros fixes**: bloqueo de click en nav atenuado, banner BD con "guardado" no "saved",
> default "NO" en clasificación, mapeo de IDs reales del HTML, `_expandirCaso(row, regs)` no `(empresaId,
> row)`, `agregarSeguimiento` no `renderSeguimientos`, alias de export en el bridge.

> **🆕 v0.1.167 (📦702+703+704 — Seguimiento Incapacidades: banner BD + lista de casos + auto-hide header):** FASE 2 y 3 del flujo de seguimiento de incapacidades en SQLite.
> **📦702 — Banner BD**: 4 estados visuales en el panel de seguimiento (is-unsaved gris, is-saved verde,
> is-exported azul, is-error rojo) con texto contextual ("Guarda el caso primero.
> Luego puedes exportarlo a Excel con un click" cuando no hay guardado).
> **📦703 — Lista de casos en BD**: vista nueva que muestra todos los casos guardados en SQLite con badges de estado (Pendiente/En Seguimiento/Cerrado),
> columna de última modificación, botón "Cargar caso" para re-abrir.
> **📦704 — Auto-hide header**: el header del panel de seguimiento se oculta automáticamente después de 30s de inactividad (optimización de espacio).
> Solo se resetea si el count de casos sube (no en polling del mismo count).

> **🆕 v0.1.166 (📦701 — Seguimiento Incapacidades: respaldo en SQLite FASE 1):** FASE 1 del nuevo flujo de
> seguimiento de incapacidades que respalda los datos en SQLite (kair.db) en paralelo al Excel legacy.
> Schema nuevo: `seguimiento_incapacidad_caso` (1 fila por caso,
> ~80 columnas normalizadas con UNIQUE por empresa+cedula+fechas) + `seguimiento_incapacidad_registro` (N filas por caso,
> FK con CASCADE, 1 fila por seguimiento con fecha/tipo/descripcion/profesional/recomendaciones/proxima_cita).
> Bridge IPC con 6 handlers: `guardar`, `listar`, `obtener`, `eliminar`, `exportarExcel`, `exportarTodos`.
> Flujo de sincronización bidireccional SQLite ↔ Excel: SQLite es la fuente de verdad,
> Excel se actualiza con un botón "Exportar a Excel" desde la UI.
> Tabla normalizada con columnas separadas (como pidió el user).
> No se migran datos existentes — se empieza desde hoy. Patrón de bridge: tabla principal + tabla de detalles,
> UNIQUE constraint por combinación natural, índices por empresa/estado/cédula,
> helpers `_aplanarCaso` (DB row → frontend JSON) y `_expandirCaso` (frontend JSON → DB row).

> **🆕 v0.1.165 (📦700 — fix updater: asar: true):** Fix crítico del sistema de updates. Con `asar: false`,
> electron-updater dejaba archivos viejos sin reemplazar.
> Con `asar: true` + `asarUnpack` para los 5 patrones (better-sqlite3, ffmpeg, .node nativos, scripts Python,
> dlls), ahora el instalador reemplaza TODOS los archivos correctamente.
> `findPython()` usa `process.resourcesPath` cuando `app.isPackaged` para encontrar el script Python dentro del asar.

> **🆕 v0.1.164 (📦699 — Dashboard: reorganización del home de empresa):** Rediseño del home de empresa con cards reagrupadas,
> KPIs más prominentes, jerarquía visual clara.
> Quick actions para los módulos más usados (Gestión de la Salud, Ausentismo, Bandeja Integrada, FURAT).

> **🆕 v0.1.163 (📦698 — fix Plan de Trabajo: math del dashboard + 0 vencidas + dona del home):** Fix crítico
> de 3 problemas en el submódulo 2.4.1 Plan de Trabajo Anual y su reflejo en el home de Gestión Integral.
> **Problema 1**: la cinta del dashboard mezclaba unidades — "Programadas" contaba ACTIVIDADES (filas del plan
> = 106) pero "Realizadas"/"Pendientes"/"Vencidas" contaban CELDAS (marcas por mes = 115/139/0),
> dando la impresión de que 115 > 106 era "imposible" cuando en realidad 1 actividad con C en 2 meses = 2 celdas-C.
> **Problema 2**: `overdueCount` NUNCA se incrementaba (la variable existía pero el bloque para sumar 1 por celda con 'P' en mes pasado no estaba).
> **Problema 3**: la dona "Avance del Plan Anual SST" del home usaba `stats.actividadesEjecutadas` (38,
> conteo de actividades) + `actividadesProgramadas: 197` (hardcoded),
> mostrando 36% inconsistente con el dashboard 44%.
> **Fix**: 4 funciones del dashboard cuentan ahora CELDAS en lugar de actividades (Programadas/Realizadas/Pendientes/Vencidas),
> `overdueCount` se calcula correctamente (`P` en mes anterior al vigente, ej ago 2026 → cuenta ene-jul),
> el `loadSpecificYearFile` envuelve `repair-plan-trabajo-excel` en try/catch (best-effort,
> no aborta la carga si el template no tiene la hoja esperada),
> el backend `calculatePlanTrabajoStats` ahora también devuelve `celdasProgramadas/Ejecutadas/Pendientes/Vencidas/porcentajeAvanceCeldas`,
> y el home (`createPlanTrabajoWidget` + `createAnnualPlanChart`) consume esos nuevos campos.
> **Resultado Tempoactiva 2026**: dashboard `254 · 47% · 119 · 135 · 24` (suma coherente: 119+135=254 ✓,
> 24≤135 ✓),
> home `120/259 · 46%` (diferencia de 1 unidad por edge case del parser — el home usa `xlsx.readFile` directo
> sin aplicar la reparación de merges B:C que sí aplica el dashboard vía `process-excel-data`,
> documentada como follow-up futuro).
> **Beneficio colateral**: el fix del try/catch en `loadSpecificYearFile` también resuelve el bug donde el
> dashboard quedaba en blanco (0/0/0/0 + charts vacíos) cuando el template .xls no tenía la hoja esperada —
> antes el `callParentAPI` rechazaba la promesa y abortaba la carga completa.

> **🆕 v0.1.160 (📦695 — Festivos colombianos en el calendario):** Las celdas de los 17 festivos colombianos
> (cobertura 2020-2030) se muestran con background sutil rosa/rojo + indicador 🇨🇴 + día en negrita roja.
> Click en el festivo abre mini-modal con info completa (nombre oficial, fecha larga, tipo,
> observación sobre el traslado si aplica).
> Módulo nuevo `shared/colombia-festivos.js` con algoritmo de Pascua (Meeus/Jones/Butcher) + 12 festivos fijos
> (8 trasladables por Ley Emiliani 51/1983 + 4 no trasladables) + 5 religiosos movibles (Jueves Santo,
> Viernes Santo, Ascensión, Corpus Christi, Sagrado Corazón) calculados dinámicamente desde Pascua.
> Cache en memoria por año. Validado 2025-2028: Pascua 2026 = 5 abril ✓, Año Nuevo 2026 jueves → 5 lunes ✓,
> 20 julio 2026 lunes → sin traslado ✓.

> **🆕 v0.1.159 (📦694 — Bandeja Integrada: fix marcar cumplido + visual + toggle):** 4 bugfixes críticos + 1 mejora visual en el calendario de la Bandeja Integrada.
> **Bug 1**: el botón "Marcar cumplido" no funcionaba — el renderer enviaba `evento_id` (snake_case,
> como columnas SQLite) pero el bridge esperaba `eventoId` (camelCase, como las funciones del bridge).
> El backend rechazaba con `VALIDATION: empresaId y eventoId son requeridos` y el user solo veía un toast genérico que desaparecía a 3s.
> Bug en 2 de 3 call sites (`app.js` de la Bandeja y `renderer.js` del header) — `calendar-detail-panel.js` ya usaba camelCase correctamente.
> Fix: cambio a camelCase en ambos + helper `_normalizeCumplidoPayload()` que acepta ambos formatos (defensa en profundidad).
> **Bug 2**: `empresaId` rechazado cuando el toggle está en "Todas las empresas" (porque `getActiveCompanyName()` retorna null en ese modo).
> Fix: `empresa_id` ahora nullable con migración defensiva.
> **Bug 3**: sync multipc fallaba con "no such column: updated_at" y "empresa_id" — sync-serializer asumía schema incorrecto.
> Fix: schema real usado en queries.
> **Bug 4**: el cumplimiento NO se reflejaba visualmente — la Bandeja Integrada tiene su PROPIO render (`renderBigCalendar` con clases custom `kair-month-event`,
> `kair-allday-chip`,
> `kair-week-allday-chip`) y el CSS `--cumplido` solo aplicaba a `kair-cal-event-chip` del componente KairCalendar que no se usa aquí.
> Fix: actualiza `state.events` del Bandeja Integrada directamente + clases CSS custom con `opacity: 0.55` + `line-through`.
> **Mejora**: toggle dinámico — el botón del modal cambia entre "Marcar cumplido" (neutral) y "Desmarcar cumplido" (borde verde) según el estado,
> con toast diferenciado (success vs info). El chip del calendario se actualiza instantáneamente al toggle.

> **🆕 v0.1.158 (📦692-693 — FURAT: navegación recursiva + crear/eliminar + metadata legacy):** 2 features grandes del submódulo FURAT 3.2.1.
> 📦692: navegación recursiva tipo explorador (click en 2019 → muestra Enero/Febrero/...; click en Enero → muestra los PDFs).
> `getLibraryData` ahora itera recursivamente con `scanFolderRecursive(MAX_DEPTH=5)`.
> Breadcrumb jerárquico con cada nivel clickeable ("Todos los Reportes > 2019 > Enero").
> Crear subcarpeta dentro de carpeta actual (botón "Crear subcarpeta acá" en context menu).
> Eliminar carpeta con context menu (patrón de 1.1.1 responsable): recursive `fs.rm` + cleanup de metadata en DB.
> 📦693: editar metadata de PDFs legacy con click derecho sobre fila de tabla → modal pre-llenado → upsert con `INSERT OR REPLACE ON CONFLICT(file_path)`.
> Después de guardar,
> se refresca tabla y dashboard para que el PDF entre en los análisis (charts de tendencia, gravedad,
> top áreas). Ahora los PDFs viejos pueden categorizarse manualmente.

> **🆕 v0.1.157 (📦690-691 — Bandeja Integrada: scroll + warnings):** 2 bugfixes en Bandeja Integrada.
> 📦691: preservar scroll de la lista al seleccionar un mail (3 fixes encadenados — el container `#mail-list-container` tiene overflow:hidden,
> el scroll real está en sub-elemento `.kair-scroll`; `loadMailBodyFromCache` se llamaba en paralelo desde
> `selectMail`+`renderMailDetail` causando 2-3 renders en cadena que se "pisaban" entre sí; ahora solo se
> actualiza el detail,
> no la lista, y se bloquea con flag `_loadingBody`).
> 📦690: silenciar warnings de `cid:` URIs en imágenes embebidas de emails HTML (reemplazados por GIF transparente 1x1 data URI de 43 bytes — el layout se preserva,
> no se hace request al browser).

> **🆕 v0.1.156 (📦658-687 — Rediseño completo FURAT 3.2.1):** Header System v2.0 (patrón 3.1.4) + KPI Strip oficial + 40+ inline styles eliminados.
> Drag-and-drop estilo macOS Finder (drop zone sobre card destino).
> Upload con metadata + tabla SQL `furat_metadata` (índices por company/date/type/severity/area).
> Dashboard analítico con 4 charts: Tendencia 12 meses (LÍNEA con PUNTOS, no barras), Por tipo,
> Por gravedad (colores semánticos), Top áreas. Biblioteca V2: 8+ iteraciones (cards amarillas,
> breadcrumb unificado, drop zone on card, header card, header 3.1.4, botón "Agregar período" verde,
> modal crear carpeta). Sub-headers simétricos + divider + fondo gris sutil.
> Contenedor unificado (Carpetas + Reportes en 1 card).
> Migración a KAIRToast moderno + kair-fv-modal unificado (mismo visor que Bandeja Integrada,
> con toolbar search/zoom/pages/rotación).
> 3 bugfixes críticos: 📦674 handlers IPC sin `ipcMain` importado (No handler registered),
> 📦673 TypeError setupEventListeners:193, 📦681 CSS con clase vieja.
> 📦684 fix 18 warnings "Unknown message type". 📦682-683 fix scroll bloqueado en modo ventana.
> 📦687 análisis con mejor UX para poco data (tendencia con línea, accident_date en Últimos Reportes,
> ribbon "análisis preliminar"). 📦685 contenedor unificado de Biblioteca.
> Helper `buildChartPreliminarRibbon()` + CSS `.furat-chart-preliminar + .furat-chart-preliminar { display: none; }` previene duplicación por bug conocido.

> **🆕 v0.1.155 (📦657):** Bandeja Integrada — Enviados muestra destinatario en lugar de remitente.
> Bug de UX clásico: en la carpeta "Enviados",
> la lista y el detalle mostraban el remitente (siempre "yo") en vez del destinatario.
> Fix backend: `getThreadsFromCache` y `getThreadFromCache` ahora hacen LEFT JOIN correlated con `email_messages` para traer `to_list`/`cc_list` del último message.
> Fix frontend: nuevo helper `getMailDisplayContact(mail)` que retorna el contacto correcto según carpeta; avatar/sender name/búsqueda del lista y header/panel del detalle usan el contacto correcto.
> En SENT, el header muestra el destinatario + "de: yo" en gris,
> y el panel "Mostrar detalles" tiene orden Gmail-style Para → CC → De.

> **🆕 v0.1.154 (📦656):** Gráfica "Capacitaciones Mensuales" del home de Recursos ahora coincide con el submódulo.
> Root cause: el algoritmo del home (`getCapacitacionesChartDataForGraph`) hardcodeaba las columnas del Excel (leía `row[3]` cuando la fecha real está en `row[5]`).
> Fix: reescritura completa del algoritmo con auto-detección de columnas leyendo el header,
> parser de fecha robusto (DMY/ISO/serial date/fallback), fallback offset ±2 columnas,
> y filtros estrictos de fila.
> La gráfica del home ahora muestra exactamente lo mismo que "Ejecución Mensual" del submódulo.

> **🆕 v0.1.153 (📦655):** Gmail — fix encoding tildes/eñes en subject.
> El raw MIME escribía el subject como UTF-8 raw,
> que Gmail/clients interpretaban como Latin-1 → `ejecución` → `ejecucÃ³n`.
> Fix: nueva `encodeMimeHeader()` que aplica RFC 2047 encoded-word (`=?UTF-8?B?<base64>?=`) a From/To/Cc/Bcc/Subject.
> Subjects con tildes, eñes y acentos ahora se ven correctos.
> **🆕 v0.1.152 (📦654):** Presupuesto — tabla más compacta (font-size 0.9rem → 0.75rem, 14.4px → 12px). Celdas, headers, editables, calculadas e inputs heredan. Caben más filas sin scroll.
> **🆕 v0.1.151 (📦653):** Presupuesto — formato inteligente de números sin ",00" cuando son enteros (0 → 0,
> 100 → 100, mantiene 1.234,56). Nueva `formatPct` para %.
> Removido sistema de notificación viejo del Presupuesto (`.k-toast` CSS, HTML `#notification`,
> función `showNotification`). Ahora usa `window.KAIRToast.show()` (sistema moderno unificado de toda la app,
> cargado también en el iframe del presupuesto).
> **🆕 v0.1.150 (📦652):** Modal Redactar potenciado — chips estilo Gmail para destinatarios (avatar + nombre + ×) en Para/CC,
> mismo estilo que el item de autocomplete seleccionado (fondo azul claro con borde).
> Comportamiento: click en autocomplete → chip, coma/Enter/blur → chip, Backspace → borrar último,
> click × → eliminar. Placeholder "Para" se oculta con chip.
> Autocomplete con mejor visual (borde + sombra más prominentes, items con border-radius, avatar 32×32).
> Alineación perfecta Para↔Asunto. Quitada la línea azul de focus. X del chip sin look de botón.
> **🆕 v0.1.149 (📦651):** Polish visual — iconos del home en gris claro (mismo color que subtítulos) + Configuración armonizada (status pill verde con dot,
> acciones horizontales con jerarquía,
> active tab con tinte sutil) + modal "Gestión de Usuario" con scroll interno (header fijo / body scrollable / footer fijo,
> max-height calc(100vh-40px)).
> **🆕 v0.1.148 (📦650-ux):** Polish visual del modal Redactar — grip del resize sutil estilo Windows (14×14,
> 2 rayitas opacidad 0.32,
> sin caja blanca) + autocomplete Gmail-style compacto (`width: max-content` min 240px max 380px,
> anclado al input) + autocomplete SOLO en Para/CC, NO en Asunto.
> **🆕 v0.1.147 (📦650):** Modal Redactar potenciado — resize custom desde grip top-left con `position:
> relative` fix (el modal NUNCA supera el área del correo) + autocomplete Gmail-style con índice de contactos
> desde `state.mails` + preservar espacios entre párrafos al enviar correos (multipart/alternative con
> text/html `white-space: pre-wrap`).
> **🆕 v0.1.146 (📦647+648+649):** Panel "Mostrar detalles" con seguridad SPF/DKIM/DMARC/TLS (pills estilo
> Gmail) + fix correos leídos vuelven a aparecer como no leídos (UPSERT CASE WHEN) + fix icono del escritorio
> + race condition electron-updater (installer.nsh customInstall + try/catch stub).
> **🆕 v0.1.144 (📦646 series,
> 13 fixes):** Fixes críticos Bandeja Integrada + Google Calendar — flicker calendario,
> día de la semana incorrecto, iframe adapter fallback, ID mismatch post-create, dedup con 2 keys,
> schema `google_event_id` + `attendees`, time zone `America/Bogota`, edit modal con attendees, safety nets.
> **🆕 v0.1.142 (📦642):** Iconos SVG Lucide en sidebar y headers — un solo color (currentColor), más liviano y consistente.
> **🆕 v0.1.141 (📦640):** Botón flotante scroll-to-top/bottom reutilizable + edición/eliminación de filas en tabla de ausentismo + hora visible en calendario semanal/diario.
> **🆕 v0.1.138 (📦608):** @file-viewer — preview nativo de Office / PDF / imágenes sin Python+LibreOffice.
> **🆕 v0.1.131 (📦581):** Update UX completo (Loops 1-10) — Claude-style, no invasivo, footer-anchored.
> **🆕 v0.1.130 (📦579):** menú nativo de Electron oculto (loop 47b).
> **🆕 v0.1.120 (📦563):** Bandeja Integrada (cliente Gmail con OAuth + SQLite cache + Gmail-look UI).
>
> Ver `AGENTS.md` (secciones "🆕 Menú nativo" y "🆕 Bandeja Integrada") para los detalles completos.

---

## 🎯 Propósito

**K+AIR** es un sistema de gestión de Seguridad y Salud en el Trabajo (SG-SST) para empresas colombianas. Cumple con la Resolución 0312 de 2019 y permite gestionar múltiples empresas desde una sola interfaz.

**Usuarios objetivo:** Departamentos de SST, administración, auditoría, gerencia.

**Owner:** Javier Robles F. (Prof. SG-SST - Esp. Gerencia de Proyectos)

---

## 🏗️ Arquitectura (resumen)

```
┌─────────────────────────────────────────────────────────┐
│                    K+AIR Electron App                    │
├─────────────────────────────────────────────────────────┤
│  RENDERER (Frontend)                                    │
│  ├── index.html, renderer.js, styles.css                 │
│  ├── modules/ (9 módulos, 52 submódulos con UI + 15 placeholder en roadmap = 67 declarados en sidebar oficial) │
│  └── renderer/bandeja-integrada/ (iframe Gmail-look)    │
├─────────────────────────────────────────────────────────┤
│  PRELOAD (Puente Seguro)                                │
│  └── preload.js (~1138 líneas, ~250 contratos IPC)      │
├─────────────────────────────────────────────────────────┤
│  MAIN (Backend Electron)                                │
│  ├── main.js (~21,643 líneas, 160+ handlers IPC)         │
│  ├── shared/ (google-gmail.js, google-auth.js, etc.)    │
│  ├── main/ (email-sync.js, db-instance.js, etc.)        │
│  └── components/ (config, seguimiento)                  │
├─────────────────────────────────────────────────────────┤
│  DATABASE                                                │
│  └── SQLite (kair.db) en app.getPath('userData')         │
│      Tablas: users, roles, sessions, companies, +5        │
│      tablas de email (Bandeja Integrada)                 │
├─────────────────────────────────────────────────────────┤
│  PYTHON (Portear/python-embed/)                         │
│  ├── Python 3.11.9 embeddable (sin instalación)         │
│  ├── 79+ paquetes (pandas, openpyxl, PyMuPDF, etc.)     │
│  └── Scripts: map_directory, actualizar_ausentismo, etc. │
└─────────────────────────────────────────────────────────┘
```

**Tecnologías clave:** Electron 37.x · Node.js · Python 3.11.9 · SQLite (better-sqlite3) · vanilla JS sin framework · BEM con prefijo `kair-`.

---





## 📦 Ausentismo (3.3.6) — SQLite es la fuente de verdad, el Excel oficial es el entregable (📦1095)

**El modelo.** La tabla `ausentismo_registros` (SQLite, `kair.db`) es la **fuente de verdad** de las
incapacidades. El Excel oficial del cliente (PI/PG/GI-FO-076, A-FR-31) es el **entregable** y se genera
**por copia**: el botón "Exportar a Excel" copia el archivo oficial, anexa las filas nuevas y **nunca
toca el original**. El histórico entra por el botón "Importar historico", que es **idempotente por
archivo**.

**Las piezas:**

| Pieza | Archivo | Qué hace |
|---|---|---|
| Tabla + IPC | `main/ausentismo-bridge.js` | 9 canales `ausentismo:*`; el schema se aplica en `initDbOnce` |
| Lector de Excel | `main/ausentismo-import.js` | SheetJS; mapea **por nombre de encabezado** y descarta las hojas TD (pivotes) |
| Exportador | `Portear/src/exportar_ausentismo.py` | openpyxl; **anexa a una copia** y devuelve `filas_por_id` |
| UI | `modules/gestion-salud/ausentismo/medicion-ausentismo.js` | Botones "Importar historico" y "Exportar a Excel" (muestran la ruta exacta) |
| UI | `modules/gestion-salud/ausentismo/registrar-ausentismo.js` | Guarda **siempre en SQLite primero** |
| Sync | `main/sync-serializer.js` | Entidad `ausentismo_registros` (solo filas `origen='app'`) |
| Tests | `main/test-ausentismo-bridge.js` (53/53) · `main/test-ausentismo-sync-roundtrip.js` (20/20) | |

**Lo que NO viaja en el sync, y por qué.** Las filas importadas del Excel oficial (5 593 por empresa)
no viajan: son el mismo archivo para las dos máquinas y el botón de import las trae del mismo lado.
`exportado_excel_en` tampoco: es un hecho de cada máquina. **Pendiente escrito:** el BORRADO de un
registro no viaja (no hay tombstone, como el que el 📦827 uso para los programas del 3.1.2).

**Reglas que salieron de este paquete (viven en `PROMPT.md` §5.62 y §5.63):** el SQL se arma contra
`PRAGMA table_info`, no contra lo que uno recuerda de la base de hoy; y `electron.exe` hay que
lanzarla por `cmd /c` porque PowerShell no espera a una app GUI.
## 📦 Ausentismo (3.3.6) — las vistas leen de SQLite, con el Excel de respaldo (📦1096)

**El modelo.** Completado el 📦1095: la tabla `ausentismo_registros` es la fuente de verdad **y las vistas
leen de ella**. "Ver registros" y "Estadísticas" piden las filas a SQLite primero; si la empresa no tiene
filas en la base, la vista cae al Excel de G: (fallback). Los botones **Editar** y **Eliminar** escriben
en la base cuando la fila viene de SQLite, y en el Excel cuando no.

**Las piezas nuevas:**

| Pieza | Archivo | Qué hace |
|---|---|---|
| Adaptador | `modules/gestion-salud/ausentismo/medicion-ausentismo.js` | `_filasDesdeSqlite` reproduce el objeto del Excel (claves por nombre de encabezado + índices 0-based) para que la tabla, los filtros y las estadísticas no cambien |
| Deduplicación | `main/ausentismo-import.js` | `_deduplicar` + `_claveCaso`: el archivo oficial trae el histórico dos veces (2 050 de 5 593 filas) |
| Edición | `main/ausentismo-bridge.js` · `preload.js` | Canal `ausentismo:actualizar` (10 canales) + `ausentismoActualizar` |
| Tests | `main/test-ausentismo-vistas.js` (43/43) | Mide sobre el código real qué claves lee la UI; mutado para comprobar que el check muerde |

**Lo que cambió en pantalla:** la cédula sale sin separadores, las fechas en ISO (`2024-04-01`), la tabla
muestra el histórico completo (753 / 1 501 / 1 289 filas) y el orden es del más reciente al más viejo.

**Lo que NO se migró:** el wizard de seguimiento (lee Excel + `PRI.xlsx`; su parseo de fechas asume D/M
— defecto preexistente) y el KPI del home (`get-ausentismo-stats`, Excel + `PRI.xlsx`).


## 📈 Gestión de Presupuesto (Recursos 1.1.3) — las tres tarjetas de indicadores ya tienen la card dentro de card

**El modelo.** La tarjeta de indicador de K+AIR tenía **cuatro** piezas, no dos: rótulo, valor, descripción y barra de avance (el patrón de `renderMetricCard()`, `modules/recursos/recursos-home.js`, con el CSS en `shared/kair-components.css:82-91`). Ese patrón **ya no es el vigente en esta vista**: desde el 28-nov-2026 las tres tarjetas de "Gestión de Presupuesto" llevan el diseño de **card dentro de card** (el mismo de Recursos 📦1113 e Inducciones 📦1114): la **externa** con el tono suave (`--kair-soft`) y el pie "Ver detalle →", la **interna** (blanca, `--kair-card`) con rótulo, **valor + chip**, bajada y **curva de 12 meses**. La barra de progreso salió y su dato (el %) pasó al chip.

**El dato de las curvas.** Cada partida tiene `asignacion` (el total del año) y **12 columnas de mes** que son la **ejecución mes a mes** (al editar un mes, el acumulado se recalcula como la suma de los meses). El **plan mensual no existe** (hay un solo total anual), así que no hay curva de "planeado": las series reales son lo ejecutado por mes, lo ejecutado acumulado y el saldo acumulado. La curva **se recorta al último mes con ejecución**: los meses que todavía no llegan no son un dato, y dibujarlos en 0 la hacía caer al piso (se leía como un colapso del presupuesto).

**Lo que NO cambió.** El hero de la vista (`.kair-hero-card`, `pres-hero-score`, `id="totalArl"`), el CSS compartido (`.kair-metric-card` la usan 7 módulos: aquí el diseño va en un **ámbito propio**, `.kair-presupuesto-strip`), el grid del strip, la tabla y las demás vistas. El pie "Ver detalle" es navegación interna: **no hace `postMessage`**.

**El sello del iframe.** `presupuesto-logic.js:39` pide esta vista en un iframe con el sello `?v=PRE-20261128-presupuesto-cards`: si el sello no sube, Electron sirve el HTML viejo del caché y **el cambio no llega a la app**. El test del 📦889 que tenía la fecha escrita a mano pasó a preguntar por la **forma** del sello (`[PREFIJO-]AAAAMMDD-desc`) y por un **piso** de fecha.

**Tests.** `main/test-presupuesto-cards-v2.js` (42/42 + 9 mordidas: recorta el script en línea de la vista y lo ejecuta en un `vm`) · `main/test-alcance-tokens-889.js` (41/41 + 22 mutaciones) · `main/test-presupuesto-824-dispatch.js` (16/16).

## 📈 Panel de Control (shell) — las cuatro tarjetas de indicadores ya tienen la card dentro de card

**El modelo.** Las cuatro tarjetas del **Panel de Control** las arma `renderDashKpis()` en el **shell** (`renderer.js`) —no es un módulo con iframe: se inyectan en un contenedor con clase `kair-dashboard kair-premium`— y su CSS es `shared/kair-premium.css` (dialecto propio, con su bloque oscuro aditivo del 📦885). El patrón viejo era rótulo + valor + chip + bajada + **barra de progreso** (`kair-kpi__bar` / `kair-kpi__fill`, pintada con `requestAnimationFrame`). Desde el 28-nov-2026 las cuatro llevan el diseño de **card dentro de card** (el mismo de Recursos 📦1113, Inducciones 📦1114 y Presupuesto 📦1117): la **externa** con el tono suave y el pie "Ver detalle →", la **interna** (blanca) con rótulo + icono, **valor + chip**, bajada y **curva**.

**El dato de las curvas.** Las series son **mensuales y reales**, y las arma el backend en `dashboard_data.kpis`: `accidents_monthly` (accidentes del mes, con la fecha del Excel 3.2.3 convertida — serial de Excel, `Date` o texto), `overdue_docs_monthly` (documentos vencidos por **mes de vencimiento**) y `plan_monthly` (avance acumulado del Plan de Trabajo, que **termina en el mismo % que el KPI**). La **ventana va de enero al mes en curso**: en el Panel un 0 es un dato real (un mes sin accidentes), a diferencia del Presupuesto, donde los meses futuros eran ausencia de dato.

**Sin dato no hay curva.** La serie vacía se dibuja como **línea de puntos**, nunca como una curva inventada. Hoy eso pasa con el KPI de PRIC (`pric_active`): se **declara** en `main.js` pero **ningún handler lo asigna**, así que llega en 0 con su serie vacía. Es un dato **preexistente**, no de esta ronda, pero la curva lo dejó a la vista.

**Lo que NO cambió.** El hero (`renderDashHero`, `.kair-hero`, `kair-hero__pct`, `kair-hero__meter`) —ni una línea— y la clase compartida `.kair-metric-card` de `shared/kair-components.css` (la usan 7 módulos). El pie "Ver detalle" es navegación **del shell**: llama `navigateToModule(mod, código)` y **no hace `postMessage`**. Ojo: el submódulo se resuelve **por código** (3.2.3, 3.3.6, 1.2.1, 2.4.1), y la clave interna que se le pasa tiene que existir **en los dos mapas**: el de navegación del shell y el de tareas (`MODULE_TASK_MAP`).

**El sello.** El Panel se carga en el shell, pero su CSS tiene sello igual: `index.html:79` pide `shared/kair-premium.css?v=20261128-panel-cards`. Como el CSS cambió, el sello **subió** y el test que lo anclaba (`main/test-empresa-893.js`, que exige el literal) se actualizó en la misma ronda: **si sube uno y no el otro, Electron sirve el CSS viejo y el cambio no llega a la app**.

**Tests.** `main/test-panel-cards-v2.js` (48/48 + 9 mordidas: recorta `renderDashKpis` y `dashSparkline` del renderer vivo y los ejecuta en un `vm`) · `main/test-panel-tema-885.js` (62/62, con los tonos de la curva declarados exentos porque salen de tokens) · `main/test-empresa-893.js` (73/73) · `main/test-hero-fila-840.js` (35/35).

**Pendientes vivos de esta ronda (28-nov-2026).** (1) **El KPI de PRIC no lo produce nadie**: `pric_active` lo lee el panel pero ningún handler lo asigna (en `main.js` no aparece la palabra `pric`), así que la tarjeta "Casos PRIC activos" muestra 0 con el chip "Bajo control" — **preexistente**, la curva nueva solo lo dejó a la vista (serie vacía → línea de puntos). Hay que decidir de dónde sale el número o bajar la tarjeta. (2) **La clave interna `'pric'` está en `MODULE_TASK_MAP` pero no en el `moduleMap` de `navigateToModule`**: riesgo latente (si una tarea llega con ese módulo, el clic no pasa nada y no da error); hoy no hay ninguna tarea con ese módulo. (3) **El cifrado LUKS del disco del `kair-server` sigue sin resolverse**. (4) **`sgsst-electron-app/modules/gestion-humana.zip` ya no está** (nunca fue trackeado por git) y `.gitignore` no tiene regla para `*.zip`. (5) **Lunes 30-nov-2026**: entra `contrato-base-2026.pdf` y se ajusta el mapa de etiquetas del tipo `contrato` en `main/gh-plantilla-campos.js` (un archivo, sin tocar código). (6) **El diseño de card dentro de card sigue en los otros módulos**: Verificación, Mejoramiento, Salud, Peligros, Integral y Amenazas — **de a uno**, empezando por Verificación.



## 📚 Programa de Capacitación (Recursos 1.2.1) — las tres tarjetas del dashboard ya tienen la card dentro de card

**El modelo.** El dashboard de "Programa de Capacitación" lo monta `CapacitacionesComponent` (`modules/recursos/capacitaciones/capacitaciones-logic.js`) **en línea** (no es un iframe): pide su HTML por `fetch('./modules/recursos/capacitaciones/capacitaciones-view.html?v=…')` y lo inyecta en el contenedor. Las tres tarjetas usaban la clase compartida `.kair-metric-card` con rótulo + valor + bajada + **barra de progreso** (`kair-progress > i`). Desde el 28-nov-2026 llevan el diseño de **card dentro de card** (el mismo de Recursos 📦1113, Inducciones 📦1114, Presupuesto 📦1117 y Panel 📦1118): la **externa** con el tono suave y el pie "Ver detalle →", la **interna** (blanca) con rótulo, **valor + chip**, bajada y **curva de 12 meses**. El hero (`.cap-hero`: eyebrow, título, mensaje, barra y score) **no se tocó**.

**El dato de las curvas.** Una sola fuente: `_seriesMensuales()` calcula `completadas[mes]`, `pendientes[mes]`, el **acumulado** de ejecutadas (que termina en el mismo número que la card) y el **promedio de participantes por mes**. La usan **las cards y las gráficas** de Chart.js: dos fuentes se contradicen en pantalla. La curva de **ejecución** es el acumulado, la de **pendientes** el reparto por mes y la de **asistencia** el promedio de participantes: si ninguna actividad tiene participantes registrados, **no hay dato** (no "cero cada mes") y su curva es la **línea de puntos**.

**Los pies.** Llevan al detalle de su dato (ejecución → el gráfico de ejecución mensual; pendientes → "En tu radar"; asistencia → el listado) y **no tocan los filtros**: los desplegables de esta vista son propios (📦1107) y no se resincronizan solos, así que filtrar por código dejaría la tabla filtrada y el desplegable diciendo otra cosa.

**Lo que NO cambió.** El hero. Las gráficas (siguen siendo Chart.js). El listado, los filtros y el modal. La clase compartida `.kair-metric-card` (la usan 7 módulos): las reglas nuevas viven bajo `.capacitaciones-container`.

**El sello.** El módulo pide su propio HTML por `fetch`, así que hay **dos sellos**: el del HTML vive en la lógica (`capacitaciones-view.html?v=CAP-20261128-v5-cards`) y el del `<script>` en `index.html` (`capacitaciones-logic.js?v=CAP-20261128-v5-cards`). El CSS del módulo se recarga en runtime (`?r=Date.now()`), así que su sello estático no importa. Los dos suben **juntos**.

**Tests.** `main/test-capacitaciones-cards-v2.js` (46/46 + 10 mordidas: recorta los 4 métodos de la lógica viva y los ejecuta en un `vm`) · `main/test-capacitaciones-pickers.js` (152/152) · `main/test-capacitaciones-tema-894.js` (63/63).

## 🎯 Objetivos y Metas (Gestión Integral 2.2.1) — las dos tarjetas del strip ya tienen la card dentro de card

**El modelo.** Este submódulo **es un iframe real**: la lógica (`modules/gestion-integral/objetivos-sst/objetivos-sst-logic.js`) lo monta con un `<iframe>` y pide la vista (`objetivos-sst-view.html?v=OBJETIVOS-20261128-v5-cards`). La vista carga **tres** hojas y solo tres: `assets/css/bootstrap-icons.css`, `shared/kair-design-tokens.css` y `shared/kair-components.css`. Sus dos tarjetas usaban la clase compartida `.kair-metric-card` peladas (rótulo + valor): sin bajada, sin chip, sin curva y sin pie. Desde el 28-nov-2026 llevan el diseño de **card dentro de card** (el mismo de Recursos 📦1113, Inducciones 📦1114, Presupuesto 📦1117, Panel 📦1118 y Capacitaciones 📦1119): la **externa** con el tono suave y el pie "Ver detalle", la **interna** (clara) con rótulo, **valor + chip**, bajada y **curva**. El hero (`.kair-hero-card`: "Plan estratégico / Objetivos del SG-SST / 7 objetivos definidos") **no se tocó**.

**El dialecto CSS.** El CSS de esta vista vive en su `<style>` inline y está scopeado bajo `.kair-premium-strip`: **no** se toca la clase compartida `.kair-metric-card` de `shared/kair-components.css` (la usan 7 módulos). Las clases del diseño (`.kair-metric-inner`, `.kair-metric-row`, `.kair-metric-badge`, `.kair-spark`, `.kair-metric-foot`) **no existen** en la hoja compartida: viven en el CSS de Capacitaciones, que este iframe **no carga**, así que se definieron aquí. El destello del pie es **propio** (`.obj-kpi-flash` + sus `@keyframes`): el de Capacitaciones (`.cap-kpi-flash`) tampoco está disponible en esta vista.

**El dato de las curvas.** La serie sale de `this.groups` + `getIndicatorResultado()` — **la misma fuente y el mismo método que pinta la tabla** — y solo entran los indicadores con **% medido**: la regla es la de la tabla (`porcentajeReal > 0` y no es una tasa: frecuencia/severidad/accidentalidad, donde el número no es un %). Lo que no está medido **no se dibuja** (no es un 0) y con un solo valor medido la curva es **punto + halo**. La escala es de **porcentajes**: el techo es **100** y lo pasa el que dibuja (`_curvaSVG(vals, uid, tope)`), porque escalar al máximo de la serie haría leer 80 y 95 como 100/100.

**Los chips.** Indicadores: "N de M medidos" (ámbar si faltan). Seguridad: "En regla · N%" / "En seguimiento · N%" / "Sin medir". El **umbral** es el del backend (`porcentajeReal >= 70`, `UMBRAL_CUMPLIMIENTO` en `main.js:17628`), pero el **denominador NO es el mismo**: el backend divide `cumplidos/total` y su `total` **incluye los indicadores sin dato** (`main.js:17937` y `17957`); la card divide sobre los **medidos**. Mismo umbral, otro denominador, otro número: el % de Prevención del home de Gestión Integral (`gestion-integral-home.js:1197`) puede ser **menor** que el de esta card. Es una **diferencia consciente** (un indicador sin dato no es un incumplimiento) y está anotada como pendiente de decisión.

**Los pies.** Indicadores → la tabla de objetivos e indicadores; Seguridad → esa misma tabla con el **principio de Prevención resaltado** (`highlightPrinciple(1)`). Navegación **local** (no `postMessage`) y **no tocan los filtros**.

**Lo que NO cambió.** El hero. La tabla. La clase compartida `.kair-metric-card`. El resto de vistas. El CSS nuevo es **solo tokens**, así que el modo oscuro se invierte solo (el shell escribe el `data-theme` del iframe: `renderer.js:1782-1792` y `7640-7653`) y **no hizo falta un bloque de tema nuevo**.

**El sello vive en TRES sitios.** (1) La URL del iframe, en `objetivos-sst-logic.js`. (2) El `<script>` **dentro de la vista** (`objetivos-sst-viewer.js`), que **estaba sin sello**. (3) El `<script>` de la lógica en `index.html`. Los tres a `OBJETIVOS-20261128-v5-cards`: si sube (1) y (3) pero no (2), la app carga la vista nueva con el viewer viejo y el markup nuevo se queda sin lógica, sin error.

**Tests.** `main/test-objetivos-cards-v2.js` (58/58 + 12 mordidas: recorta los 4 métodos nuevos del viewer vivo y los ejecuta en un `vm`) · barrido amplio 79 verdes / 0 rojos · barrido de caracteres no latinos y de fin de línea 0/0.

**Pendientes vivos.** (1) El diseño de card dentro de card sigue en **Verificación, Mejoramiento, Salud, Peligros, Integral y Amenazas**, **de a uno**. En **Verificación** sus 3 cards ("Total Actividades", "Eficacia del Ciclo", "Hallazgos Críticos") **no tienen serie mensual real**: el avance por sección del ciclo RAD y los % por proceso son lo honesto, y "Hallazgos" no tiene serie. (2) **El % de Prevención de esta card y el del home de Gestión Integral no usan el mismo denominador** (aquí "medidos", allá "total"): decide el owner si se igualan y, si se igualan, se cambian los dos lados en la misma ronda.



## 🎯 Home de Gestión Integral (shell) — las tres tarjetas de la tira ya tienen la card dentro de card

**El modelo.** El home de "Gestión Integral" **no es un iframe**: se monta en el **shell** (`renderer.js`) y su HTML lo arma `modules/gestion-integral/gestion-integral-home.js`. Su CSS tiene **dos fuentes**: la compartida `shared/kair-components.css` (`.kair-health`, `.kair-metric-card`, `.kair-hero-card`, `.kair-progress`) y su **propia**, que el módulo inyecta con `injectStyles()` y que está scopeada bajo `.gestion-integral-home`. Las tres tarjetas (Plan de trabajo anual, Objetivos SST y Evaluación inicial) usaban la clase compartida `.kair-metric-card` peladas: rótulo + valor + bajada + **barra de progreso** (`.kair-progress > i`), con el color de la barra salido de la regla `variant` (≥70 ok, ≥40 warning, si no danger). Desde el 28-nov-2026 llevan el diseño de **card dentro de card** (el mismo de Recursos 📦1113, Inducciones 📦1114, Presupuesto 📦1117, Panel 📦1118, Capacitaciones 📦1119 y Objetivos y Metas 📦1120): la **externa** con el tono suave y el pie "Ver detalle", la **interna** (clara) con rótulo, **valor + chip**, bajada y **curva**. El hero (`.kair-hero-card`: "Estado general", el mensaje y el score) **no se tocó**.

**El dato de las curvas.** Cada curva sale de la **misma fuente que el número de su tarjeta**: (1) **Plan**: el avance **acumulado mes a mes** (`plan_trabajo.avancePorMes`), que termina en el mismo % que el chip, con la ventana de **enero al mes en curso** (`currentMonthIdx`); (2) **Objetivos**: el **% de cada principio** (`objetivos.porPrincipio`), solo los que tienen indicadores; (3) **Evaluación inicial**: el **% de cada fuente** (Ministerio y ARL), que es de donde sale el combinado. Las tres son **porcentajes**, así que la curva tiene **techo fijo 100** (`_curvaSVG(vals, uid, tope)`): escalar al máximo de la serie haría leer 80 y 95 como 100/100.

**La barra sale y su dato pasa al chip.** "36% de avance", "47% de cumplimiento" y "3 hallazgos críticos", con **el mismo tono** que usaba la barra. Si no hay dato, el chip dice **"Sin datos"** y la curva es la **línea de puntos**: sin dato no hay curva.

**Los pies.** Plan → el gráfico "Ejecución del Plan Anual" (scroll + destello propio `.gi-kpi-flash`); Objetivos → el submódulo **2.2.1 Objetivos SST**; Evaluación inicial → el submódulo **2.3.1 Evaluación inicial del SG-SST** (los títulos con el código, tal como aparecen en el maestro de `renderer.js`). Navegación **local** del shell (`showSubmoduleContent`), **no** `postMessage`.

**El esqueleto tiene que crecer con la card.** El `skeleton` del home (`shared/kair-skeleton.js`) usa la **clase real** `.kair-metric-card` y su alto venía de `styles.css` (`--ks-kpi-minh`, 110-140 px): con la card nueva en 224 px, al llegar los datos todo saltaba de lugar. La altura se corrige **en el ámbito del módulo** (`.gestion-integral-home .kair-health .kair-metric-card`), que es lo que el propio `styles.css` documenta para alinear un esqueleto sin tocar el archivo compartido (lo usan los 7 homes).

**Lo que NO cambió.** El hero. La tabla. El gráfico de ejecución del plan. "En tu radar". La grilla de submódulos. La clase compartida `.kair-metric-card` y `shared/kair-skeleton.js`.

**El sello.** Un solo: `index.html` pide `modules/gestion-integral/gestion-integral-home.js?v=GESTION-INTEGRAL-20261128-v1-cards`.

**Pendientes vivos (anotados, no tocados).** (1) **El fondo del home es fijo** (`.gestion-integral-home { background: #f8f9fa }`): en modo oscuro el canvas del módulo sigue claro mientras las cards se ponen en oscuro. **Los 7 homes** tienen lo mismo (Salud 1013, Peligros 683, Recursos con `--k-bg-app`): es una decisión para los 7, no para este módulo. (2) **La curva de Objetivos no suma el chip**: el chip es `objetivos.porcentaje` (todo el módulo) y la curva es el % de cada principio (cada uno con su denominador): muestra el detalle detrás del número.

## 🎯 Evaluación Inicial del SG-SST (2.3.1) — las tres tarjetas del dashboard ya tienen la card dentro de card

**El modelo.** Este submódulo **no es un iframe**: `renderer.js` le pasa un contenedor del documento principal y el componente (`modules/gestion-integral/evaluacion-inicial-sg-sst/evaluacion-inicial-view.js`) **inyecta su propio marcado** desde `marcadoVista()` (no hay HTML suelto que cargar). Su CSS es `evaluacion-inicial-view.css`, **todo scopeado bajo `.ev-scope`**, y el módulo tiene **su propia isla de tokens**: un bloque `:root` (claro) y dos bloques oscuros (`[data-theme="dark"] .ev-scope` y `[data-theme="dark-legacy"] .ev-scope`). Las superficies (`--kair-card`, `--kair-soft`, `--kair-line`) y las tipografías vienen del shell (`shared/kair-design-tokens.css`), que el `index.html` raíz carga después de la hoja del módulo. La tira era `.kpi-strip` con 3 tarjetas **planas** (icono + número + rótulo). Desde el 28-nov-2026 llevan el diseño de **card dentro de card**: la **externa** (`kpi-card--v2`) con el tono suave y el pie, la **interna** (`kpi-inner`, clara) con rótulo, **valor + chip**, bajada y **curva**. El **medidor** de "Estado General de Cumplimiento" (arco, valor, chip y "Balance Ciclo PHVA") **no se tocó**.

**El dato de las curvas.** (1) **Cumplimiento**: el **% de cada capítulo del estándar** (el código del estándar es "1.1.1", el primer segmento es el capítulo), con el **mismo denominador que el número grande** (`cumplidos / totalItems`, en `utils/evaluacionPdfParser.js`); (2) **Hallazgos críticos**: los críticos de cada capítulo, con la **misma definición** del número (no cumple y `max >= 4`), así que la curva **suma** el número; (3) **Planes pendientes**: los pendientes de cada **mes de vencimiento**; los que no tienen fecha se cuentan aparte ("N sin fecha") y **no** se inventan un mes. Solo la primera es porcentaje → **techo fijo 100**; las otras dos son conteos → escala contra el máximo de la serie.

**Los chips y los pies.** Los chips usan el vocabulario del módulo (`chip--green` / `--amber` / `--red` / `--slate`) con los **umbrales del propio medidor** (≥80 verde, ≥50 ámbar, si no rojo); sin dato dicen **"Sin datos"** y la curva sale como **línea de puntos**. Los pies: cumplimiento → el medidor (scroll + destello propio `.ev-kpi-flash`), críticos → la pestaña de Hallazgos, planes → la pestaña de Planes de Acción. Navegación **local** del módulo (no `postMessage`).

**La trampa de este módulo: `$q` es `querySelector`.** Buscar un id **sin** almohadilla (`$q('spark-cumplimiento')`) devuelve `null` en silencio: `querySelector` busca una **etiqueta**. Las curvas se veían vacías y ningún error las delataba; el mock del test se puso estricto (como el `querySelector` real) y el bug tiene su propia mordida.

**Tests.** `main/test-evaluacion-inicial-cards-v2.js` (55/55 + 17 mordidas: recorta los comentarios y ejecuta el JS real en un `vm`) · `tools/lab/test-evaluacion-inicial-v2.js` (65/65: el check del markup viejo se actualizó en esta ronda y se le sumó uno de "card dentro de card").


## 📋 Verificación (6.1) — las tres tarjetas de la tira del hero ya tienen la card dentro de card

**El modelo.** El home de "Verificación" (`modules/verificacion/verificacion-home.js`, clase `VerificacionHome`) **no es un iframe**: se monta en el **shell** (`renderer.js` le pasa un contenedor) y su CSS **no está en una hoja**: `injectStyles()` estaba **vacío** y todo salía de `shared/kair-components.css`. El contenedor lleva la clase `verificacion-home` (el ámbito del CSS nuevo). La tira es `.kair-health` con un hero (`.kair-hero-card`, "CUMPLIMIENTO DE VERIFICACIÓN") + 3 `.kair-metric-card` **planas** (rótulo + valor + bajada + barra `.kair-progress`). Desde el 28-nov-2026 llevan el diseño de **card dentro de card**: la **externa** (`.kair-metric-card--v2`) con el tono suave y el pie, la **interna** (`.kair-metric-inner`, clara) con rótulo, **valor + chip**, bajada y **curva**. El **hero no se tocó**.

**El dato de las curvas.** Cada curva es el **desglose de su propio número, en su unidad**: (1) **Total Actividades (31)**: las **actividades de cada proceso** (18 + 4 + 6 + 3) — la serie **suma** el número; (2) **Eficacia del Ciclo (72%)**: el **% de cada proceso** (78 · 75 · 67 · 67) — el número es su **promedio** y la curva tiene **techo fijo 100**; (3) **Hallazgos Críticos (3)**: los **hallazgos por estado** (3 · 7 · 24) — el **primer punto** es el número. Si el número de la eficacia viniera de un **ciclo real**, ese promedio ya no lo desglosa: la serie queda vacía (línea de puntos) y el chip dice "Ciclo real".

**Los pies.** Actividades → el gráfico "Cumplimiento por submódulo" (scroll + destello propio `.ver-kpi-flash`); eficacia → el submódulo **6.1.3 Revisión de la alta Dirección** (el **título EXACTO** del maestro de `renderer.js`); hallazgos → el panel "En tu radar". Navegación **local** del shell: no hay `postMessage`.

**El CSS vive en `injectStyles()`**, scopeado bajo `.verificacion-home .kair-health`, **solo tokens** (el oscuro se invierte solo) y **sin hex**. `shared/kair-components.css` y `shared/kair-skeleton.js` no se tocaron (los usan 7 módulos). El **esqueleto** dibuja las métricas con la clase real `.kair-metric-card`, así que tiene su propia regla de alto en el ámbito del módulo: si la card crece, el esqueleto crece en la misma ronda.

**Un dato que NO se cambió.** El backend de 6.1.3 (`main/revision-alta-direccion-bridge.js`, handler `cargarTodo`) **no devuelve `cicloActivo`**: el home **siempre** muestra el **estimado** (el promedio de los 4 procesos). El submódulo 6.1.3 sí deriva el ciclo activo de `revisiones` (`revision-alta-direccion-component.js:808-813`); ese patrón **no se aplicó** al home en esta ronda y queda anotado como decisión pendiente.

**El sello vive en UN sitio** (`index.html`): `VERIFICACION-20261128-v2-cards`.

**Tests.** `main/test-verificacion-cards-v2.js` (52/52 + 17 mordidas: carga el home vivo en un `vm` con un DOM mínimo y lo ejecuta) · 12 mutaciones sobre el código real · barrido amplio 82/0.

## 📋 Plan de Trabajo Anual SST (2.4.1) — las cuatro tarjetas del dashboard ya tienen la card dentro de card

**El modelo.** Este submódulo **es un iframe real**: `modules/gestion-integral/plan-trabajo/plan-trabajo-logic.js` lo monta con un `<iframe>` y pide la vista (`plan-view.html?v=PLAN-20261128-v4-kpi-cards`). La vista es un documento **autocontenido** (HTML + CSS + JS inline): su CSS **no está en ninguna hoja**, no carga el CSS de otros módulos y **no tiene modo oscuro** (no hay `data-theme` ni `prefers-color-scheme`): solo su `:root` claro con tokens propios (`--kair-surface`, `--kair-border`, `--kair-border-soft`, `--kair-blue/green/amber/red/slate` + sus `*-soft`/`*-text`). Las 4 tarjetas del "Dashboard de Avance" (Programadas, Realizadas, Pendientes y Vencidas) eran **cards planas**: rótulo + número + icono + bajada. Desde el 28-nov-2026 llevan el diseño de **card dentro de card** (el mismo de Recursos 📦1113, Capacitaciones 📦1119, Objetivos y Metas 📦1120, el home de Gestión Integral 📦1121, Evaluación Inicial 📦1122 y Verificación 📦1123): la **externa** (`.kair-kpi--v2`) con el tono suave y el pie, la **interna** (`.kair-kpi__inner`, clara) con rótulo, **valor + chip**, bajada y **curva**. El **hero no se tocó** (lo pidió el owner).

**El dato de las curvas.** Cada curva es el **desglose de SU propio número**: (1) **Programadas (254)**: el total de cada mes (ejecutadas + planificadas) — la serie **suma** el número; (2) **Realizadas (119)**: las ejecutadas de cada mes — la serie **suma** el número; (3) **Pendientes (135)**: las planificadas de cada mes — la serie **suma** el número; (4) **Vencidas**: las planificadas de los meses **ya cerrados** (un mes que no ha terminado no tiene vencidas) — la curva **solo se dibuja si esa serie suma el número que se muestra**.

**"Sin dato" NO es un 0.** El número de vencidas se **calcula** en la app real (las pendientes de los meses ya cerrados: 86 = 86 ✓). En el **dataset de muestra** es un **literal**, y el 28-nov-2026 pasó de **41 a 87** (= ΣP de Ene-Oct, los meses ya cerrados): con 41 no cuadraba con su propio reparto mensual, así que la curva no podía desglosarlo y la tarjeta caía en "Sin desglose". **El test lo fija**: el literal tiene que ser una **suma de meses ya cerrados** (un prefijo de las P: 1, 2, 2, 2, 4, 17, 26, 45, 66, 87, 111, 135), con su propia mordida (87 → 41). Cuando no cuadra: la curva **no se dibuja** (línea de puntos, en gris), el chip dice **"Sin desglose"** y la bajada dice **"El plan no desglosa las vencidas"**.

**El techo del scroll.** La vista **no scrollea el documento**: el scroll lo lleva `#plan-scroll` (`overflow:auto`), con el título y las tabs fijos arriba. `main/test-plan-scroll-895.js` lo vigila con tres checks: que **no** aparezca `scrollIntoView(`, que **no** se toque `window.scrollTo`/`document.body.scrollTop` y que haya **exactamente una** escritura de `scrollTop` (la del contenedor del Gantt). Los pies mueven **solo** `#plan-scroll` (`caja.scrollTo({top, behavior:'smooth'})`, margen de 24 px, recorte a 0 y al máximo). **Y los nombres del código nuevo son a propósito distintos** (`caja`, `destino`, `tope`, `margen`, `rectCaja`, `rectObj`): ese test **muta el archivo buscando textos exactos**, y si el código nuevo usara `desired`/`max`/`scR`, la mutación pegaría en el código nuevo y el test **deja de detectar el defecto que vigila**.

**Los pies.** Programadas → "Actividades por Estado" (`#ch-estado`); realizadas → "Avance Mensual" (`#ch-avance`); pendientes → "Actividades por Mes y Estado" (`#ch-mes`); vencidas → la pestaña **Cronograma** con un aviso que dice cuántas hay. Navegación **local** de la página: no hay `postMessage` en los pies.

**El CSS vive en el `<style>` del propio módulo**, scopeado bajo `.kair-kpis`, **solo tokens** (la externa con `--kair-border-soft`, la interna con `--kair-surface`) y **sin hex**. El destello del pie es **propio** (`.kair-card.plan-kpi-flash`): esta página no carga el CSS de ningún otro módulo. **No se inventó un bloque de tema oscuro**: la vista no tiene modo oscuro.

**El sello vive en UN sitio** (`plan-trabajo-logic.js`, no el `index.html`): `PLAN-20261128-v4-kpi-cards`.

**Tests.** `main/test-plan-kpi-cards-v2.js` (117/117 + 22 mordidas: recorta las funciones del archivo vivo y las ejecuta en un `vm` con un DOM mínimo y una fecha fija) · 16 mutaciones sobre el código real · `main/test-plan-scroll-895.js` (31/31) · barrido amplio 82/0.
## 📋 Archivo y Retención Documental (2.5.1) — las cuatro tarjetas de indicadores ya tienen la card dentro de card

**El modelo.** Este submódulo **es un iframe real**: `modules/gestion-integral/archivo-retencion/archivo-retencion.js` lo monta con un `<iframe>` (`index.html?v=ARCHIVO-20261128-v2-cards`). La vista carga su CSS y su JS con ese mismo sello y **tiene modo oscuro propio** (`:root` claro + `[data-theme="dark"]` y `[data-theme="dark-legacy"]`). Las 4 tarjetas (Total 114, Documentos 42, Registros 67 y Archivo muerto 0) eran **cards planas** (icono + número + rótulo); desde el 28-nov-2026 llevan el diseño de **card dentro de card**: la **externa** (`.kair-kpi--v2`) con el tono suave (`--kair-surface-2`) y el pie, la **interna** (`.kair-kpi__inner`, clara) con rótulo, **valor + chip**, bajada y **curva**. Aparece el **filtro por tipo** (`f-tipo`), que es lo que permite que los pies de Documentos y de Registros lleven la tabla a su tipo. Este módulo **no tiene hero**.

**El dato de las curvas.** Cada curva es el **desglose de SU propio número** y las 4 dimensiones son **distintas**: Total → disposición final (Sin definir · Obsoleto · Muerto, los 3 canónicos siempre); Documentos → año de creación; Registros → tiempo de retención; Muertos → tipo con reparto **excluyente** (un registro puede ser documento **y** registro: "Ambos" va aparte). Con 0 muertos no hay desglose: **línea de puntos**, nunca un 0.

**Tests.** `main/test-archivo-retencion-cards-v2.js` (106/106 + 29 mordidas: ejecuta la vista viva en un `vm` con un DOM simulado) · `main/test-archivo-retencion-premium.js` (61/61, actualizado en la misma ronda porque fijaba el markup viejo) · barrido amplio 84/0.
## 📋 Identificación y Evaluación de Bienes y Servicios (2.9.1) — las cuatro tarjetas de indicadores ya tienen la card dentro de card

**El modelo.** Este submódulo **no** es un iframe: vive en `modules/gestion-integral/evaluacion-proveedores/` y su CSS y su JS se piden desde el `index.html` del shell, con **dos sellos** (`PROV-20261128-v3-cards`). El HTML va embebido en un template literal dentro de `evaluacion-proveedores.js`. El **estado no viene del Excel**: el módulo lo deriva del **puntaje** (`>= 80` aprobado, `1-49` rechazado, lo demás pendiente). El módulo tiene **scroll propio** (`.ep-content-scroll`).

**El diseño.** Las 4 tarjetas (Total Evaluados, Aprobados, Pendientes, Rechazados) son **card dentro de card**: la **externa** (`.ep-kpi--v2`) toma el tono suave (`--ep-surface-2`, token nuevo) y envuelve a la **interna** (clara, `--ep-surface`), que lleva rótulo, **valor + chip**, bajada y **curva**; el **pie vive en la externa, fuera de la interna**. Los ids (`ep-kpi-total`, `ep-kpi-approved`, `ep-kpi-pending`, `ep-kpi-rejected`) se conservan y los iconos salen (el color queda en el chip).

**Las curvas.** Total, Aprobados y Rechazados van por **tipo** (Bien / Servicio, reparto excluyente); Pendientes van por **mes de evaluación** (+ "Sin fecha"), porque ahí lo que importa es la antigüedad de lo que falta. Cada serie **suma** el número de su tarjeta. Sin dato = **línea de puntos**, nunca un 0. El chip del Total es el **puntaje medio** de los evaluados.

**Los pies.** Total → tabla completa (limpia filtros); Aprobados / Pendientes / Rechazados → el filtro por estado **que ya existía** (`ep-filter-status`). El scroll lo lleva `caja.scrollTo` sobre `.ep-content-scroll` (**nunca** `scrollIntoView`) y la tabla **destella** (`ep-kpi-flash`, propio del módulo).

**El CSS** va en la hoja propia del módulo, scopeado bajo `.evaluacion-proveedores .ep-kpis`, **solo con tokens**. El modo oscuro del módulo es **mínimo** (solo repinta el header): sus tokens no se invierten y las tarjetas se ven igual que en claro. Test: `main/test-evaluacion-proveedores-cards-v2.js` (100/100 + 22/22) · barrido amplio 85/0.
## 📋 Evaluación y Selección de Proveedores y Contratistas (2.10.1) — las cuatro tarjetas del dashboard ya tienen la card dentro de card

**El modelo.** Este submódulo **no** es un iframe: vive en `modules/gestion-integral/evaluacion-seleccion/` y su CSS y su JS se piden desde el `index.html` del shell, con **dos sellos** (`EVS-20261128-v3-cards`). Todo el HTML va embebido en una **string** (`MARKUP_RAW`) dentro de `evaluacion-seleccion-v2.js`; el markup se busca **con las comillas escapadas**. El módulo tiene **modo oscuro propio** (tokens `--kair-*` + bloque `[data-theme="dark"]`) y **NO tiene scroll propio**: los pies cambian de pestaña, no scrollean. El **estado** de un asociado lo deriva el módulo del **puntaje** (no viene del servicio).

**El diseño.** Las 4 tarjetas (Asociados registrados, Evaluaciones pendientes, Reevaluaciones del mes, No conformidades activas) son **card dentro de card**: la **externa** (`.evs-kpi--v2`) toma el tono suave (`--kair-surface-2`, token nuevo) y envuelve a la **interna** (clara, `--kair-surface`), que lleva rótulo, **valor + chip**, bajada y **curva**; el **pie vive en la externa, fuera de la interna**. Las tres que eran `<button>` **dejan de serlo** (un botón dentro de un botón es inválido): el **pie es el botón** y la tarjeta es un `<article>` clicable como atajo (el pie detiene la propagación).

**Las curvas.** Asociados por **tipo** (Proveedor / Contratista, excluyente); Pendientes por **mes de registro** (+ "Sin fecha"); Reevaluaciones del mes por **resultado**; No conformidades activas por **estado**. Cada serie **suma** el número de su tarjeta. Sin dato = **línea de puntos**, nunca un 0.

**Los pies.** Asociados → Registro; Pendientes → Evaluación; Reevaluaciones → Reevaluación; No conformidades → No Conformidades con el filtro "Abiertas".

**El CSS** va en la hoja propia del módulo, scopeado bajo `.evs-kpi-strip`, **solo con tokens**, y el bloque nuevo va **antes** del `@media` (si no, el responsive no aplica). Test: `main/test-evaluacion-seleccion-cards-v2.js` (121/121 + 22/22) · barrido amplio 86/0.
## 📊 Medición del Ausentismo (3.3.6) — el home ya tiene cuatro tarjetas de indicador y la cuarta salió sin tocar el backend

**El modelo.** Las tarjetas del home de "Medición del Ausentismo" se alimentan del handler `get-ausentismo-stats` (`main.js:20011`), que cruza **GI-FO-076** (el Excel oficial "AUSENTISMO POR ARL Y EPS") con **PRI.xlsx** (el registro de seguimiento) y clasifica cada caso: con cierre → Cerrado, con seguimiento sin cierre → Activo, sin registro en PRI → Pendiente. El handler devuelve `pendientes`, `activos`, `cerrados`, **`total`**, `year` y `mes`: **el total, el año y el mes ya viajaban y no se mostraban**.

**Lo que cambió.** La cuarta tarjeta, **"Total de Casos"** (`ausentismoTotal`), va **de primera** en la fila y pinta `data.total`; la rejilla `.aus-kpis` pasó de `repeat(3, 1fr)` a `repeat(4, 1fr)`. El modo degradado (📦459) la cubre en las cinco ramas, con "—" y la marca de "no disponible", igual que las otras tres. **Cero cambios en `main.js`**: el dato ya venía.

**Lo que hay que saber del número.** El universo son las incapacidades de **más de 15 días** (`main.js:20380`) del **año en curso** (`main.js:20393`), y el mapa deduplica por cédula: las cuatro tarjetas cuentan **personas**, no eventos de incapacidad. La unidad de la fila es el trabajador con incapacidad de más de 15 días.

**Lo que se dejó anotado sin tocar.** El home corta a **>15 días** y la vista "Estadísticas" a **≥10 días**: el mismo módulo usa dos umbrales para lo mismo. Y el "Docs Pendientes" de "Estadísticas" está marcado como **simulado** en el propio código.

**Tests.** `main/test-ausentismo-kpi-total.js` (24/24, con `loadStats()` extraído del archivo vivo y ejecutado) · `tests/ausentismo/test-premium.js` (121/121, el invariante ahora exige los 4 IDs de KPI).

## 📊 Medición del Ausentismo (3.3.6) — la quinta tarjeta viene de otra fuente (SQLite) y el home ya aprovecha la ventana

**El modelo.** Las cuatro tarjetas de ausentismo salen del Excel **GI-FO-076** (handler `get-ausentismo-stats`). La quinta, **"Gestantes en Seguimiento"** (`gestionActivas`), sale de **otra fuente**: la base **SQLite** de gestaciones (`main/gestacion-bridge.js`, handler `gestacion:getStats` → `_handlerGetStats`, que devuelve `total`, `activas`, `enLicencia`, `altoRiesgo`, `proxLicencia` y `cerradas`). Es otro sujeto y otro conteo: **personas en estado de gestación**, no incapacitated. La clave de empresa es la misma que usa el módulo de gestión (`getCompanyName()` → `window.parent.currentCompany`), y el iframe llega al IPC por el proxy genérico del padre (`medicion-ausentismo.js`: `api[data.channel](...args)`).

**Lo que cambió.** La quinta tarjeta va **al final de la fila** (de primera en el módulo de gestación, no en el home de ausentismo) con el **acento rosa** `--aus-pink` de la sección "Salud Materna y Gestación", para que no se lea como otro caso de ausentismo; pinta `activas` y una línea de detalle con las gestantes en alto riesgo. La carga es **independiente**: `loadGestionStats()` va aparte de `loadStats()`, y si SQLite falla esa tarjeta muestra "—" (con su propio motivo) mientras las cuatro de ausentismo siguen con sus números reales —un `try` compartido habría dejado las cinco en "—", que es mentir. `markKpiAsUnavailable()` ahora acepta un **motivo opcional**.

**El tamaño.** El home subió su tope de ancho de 1120 a **1680 px** (el iframe ocupa todo el ancho del módulo) y su tipografía **escala con la ventana**: `html { font-size: clamp(16px, calc(0.95vw + 4px), 20px) }` — todo lo que está en `rem` crece con ella, así que al maximizar el contenido deja de verse pequeño. La rejilla de las cinco tarjetas se reparte por anchos: **5 / 3 / 2 / 1**.

**Tests.** `main/test-ausentismo-kpi-gestion.js` (51/51, con `loadGestionStats()` extraído del archivo vivo y ejecutado, y con la independencia de las dos fuentes como invariante) · `main/test-ausentismo-kpi-total.js` (24/24) · `tests/ausentismo/test-premium.js` (121/121, el invariante ahora exige los **5** IDs de KPI).

## 🖋️ Generador de Actas del COPASST (Recursos) — la fecha y las dos horas se toman con calendario y rejilla propios, y el `<input>` nativo sigue siendo la fuente de verdad

**El modelo.** El formulario de "Generador de Actas" del COPASST lo arma `showRealizarActasInterface()` (`modules/recursos/copasst/copasst-logic.js`): se inyecta **en el DOM del shell** (no es un iframe) con un `<style>` propio. Sus tres campos de fecha y hora eran `<input type="date" id="fecha">`, `<input type="time" id="inicia">` y `<input type="time" id="termina">`, y ese patrón de desplegable ya existía en el formulario de ausentismo (📦1101, `modules/gestion-salud/ausentismo/medicin-ausentismo.js`).

**Lo que cambió.** Cada una de las tres casillas ganó un wrapper `.cop-dd` con `data-cop-dd="fecha|inicia|termina"`, un botón `.cop-dd__toggle` (icono de calendario o de reloj + chevron) y un menú `.cop-dd__menu`. La **fecha** usa un calendario propio (42 celdas, la semana en lunes, con "Limpiar" y "Hoy"); las **dos horas** usan una rejilla propia de **96 horarios en pasos de 15 minutos** (4 columnas × 24 filas), en formato **24 h** (es lo que va al Excel), que abre **centrada en la hora que ya tenía el campo**. El CSS va contenido en `.copasst-actas-container`, con su bloque oscuro.

**Lo que NO cambió, y es lo que sostiene el diseño.** El `<input>` nativo **queda oculto pero intacto, con su ID**: es la fuente de verdad. `handleExportExcel()`, `prepareExcelChanges()` (que escriben las filas 7, 9 y 10 del Excel) y `handleAutoFill()` leen y escriben igual que antes. El desplegable es una vista encima del input, no un reemplazo. El autollenado, que cambia la fecha por fuera del desplegable, necesita `_syncCopasstPickers()`: sin eso el botón mostraría la fecha vieja y el Excel llevaría la nueva.

**La regla de negocio añadida.** La **Hora Fin no puede ser anterior a la Hora Inicio**: esas casillas quedan deshabilitadas, y si se mueve el Inicio y el Fin había quedado antes, el Fin lo sigue. Es una adición a lo pedido.

**El sello.** `index.html:518` pide `copasst-logic.js?v=COPASST-20261126-v4-actas-pickers`: sin subir el sello, Electron sirve el JS viejo del caché y el cambio no llega a la app.

**Tests.** `main/test-copasst-actas-pickers.js` (75/75, con `_buildMonthGrid` y `_buildTimeSlots` **extraídos del archivo vivo y ejecutados**, y 8 mutaciones que muerden) · `main/test-copasst-tema-890.js` (47/47, su constante de sello se actualizó al nuevo).

## 🖋️ Generador de Actas del Comité de Convivencia (Recursos) — la fecha y las dos horas con desplegables propios, y el formulario deja de estar blanco en el tema oscuro

**El modelo.** El formulario de "Conformación de Comité de Convivencia" lo arma `showRealizarActasInterface()` (`modules/recursos/comite-convivencia/comite-convivencia-logic.js`): se inyecta **en el DOM del shell** (no es un iframe) con un `<style>` propio. Sus tres campos de fecha y hora eran `<input type="date" id="fecha">`, `<input type="time" id="inicia">` y `<input type="time" id="termina">` — el mismo esqueleto del Generador de Actas del COPASST, con otro contenedor (`.convivencia-actas-container`) y otro Excel: la fecha va a la **fila 9**, el inicio a la **11** y el fin a la **12**.

**Lo que cambió.** Las tres casillas pasaron a desplegables propios, con el prefijo de clases `ccv-` (para no mezclarse con las del COPASST, que viven en la misma pantalla): la **fecha** usa un calendario propio (42 celdas, semana en lunes, con "Limpiar" y "Hoy") y las **dos horas** una rejilla de **96 horarios en pasos de 15 minutos** en **24 h**, que abre **centrada en la hora que ya tenía el campo**. El bloque de CSS y los once métodos **se extrajeron del archivo vivo del COPASST (📦1104)** y se adaptaron, para que las dos implementaciones no puedan divergir.

**Lo que NO cambió.** El `<input>` nativo **queda oculto pero intacto, con su ID**: `handleExportExcel()`, `prepareExcelChanges()` y el autollenado leen y escriben igual que antes. El desplegable es una vista encima del input, no un reemplazo.

**El arreglo de fondo: el tema oscuro del formulario no aplicaba.** El bloque heredado usaba `.convivencia-actas-container[data-theme="dark"]`, con el atributo **en el contenedor**, pero el tema lo pone la Isla 1 en **`<html>`** (`renderer.js`, `scripts/theme-manager.js`): esas **13 reglas nunca aplicaron** y el formulario salía con la tarjeta blanca en el tema oscuro. Ahora usan `[data-theme^="dark"] .convivencia-actas-container`, la forma que exige `PROMPT.md` §4.

**El sello.** `index.html:520` pide `comite-convivencia-logic.js?v=CONVIVENCIA-20261126-v2-actas-pickers`: sin subir el sello, Electron sirve el JS viejo del caché y el cambio no llega a la app. El sello del `portal-logic.js` **no se tocó**: ese archivo no cambió.

**Tests.** `main/test-comite-convivencia-actas-pickers.js` (86/86, con `_buildMonthGridCcv` y `_buildTimeSlotsCcv` **extraídos del archivo vivo y ejecutados**, y 11 mutaciones que muerden) · `main/test-copasst-actas-pickers.js` (75/75).

## 🖋️ Programa de Capacitación (Recursos) — el modal Editar Capacitación toma la fecha, la hora y el tipo con desplegables propios, y los campos nativos siguen siendo la fuente de verdad

**El modelo.** El modal "Editar Capacitación" vive en `modules/recursos/capacitaciones/capacitaciones-view.html` (se pide por `fetch` y se inyecta en el DOM) y su lógica en `capacitaciones-logic.js`. A diferencia de los dos generadores de actas, aquí **no hay hora de INICIO ni de FIN**: hay **una sola hora, y es opcional**. El campo nativo ya traía su ventana: `<input type="time" id="trainingHora" min="06:00" max="20:00">`. El modal se monta en `document.body` (`_mountModalToBody()`), o sea **fuera del contenedor con scope**.

**Lo que cambió.** Las tres casillas (Fecha Programada, Hora y Tipo) pasaron a desplegables propios, con el prefijo de clases `cap-` (para no mezclarse con los del COPASST ni los del Comité de Convivencia, que conviven en la misma pantalla). Cada una ganó un wrapper `.cap-dd` con `data-cap-dd="trainingDate"` / `"trainingHora"` / `"trainingType"`, un botón `.cap-dd__toggle` (icono de calendario, de reloj o de etiqueta, más el chevron) y un menú `.cap-dd__menu`. El `<input>` y el `<select>` nativos quedan ocultos con `display: none` (`cap-dd__native`), **conservando su ID, su `required` y su `min`/`max`**. El CSS vive en `capacitaciones-view.css` (48 067 → 54 946 B) y los doce métodos en `capacitaciones-logic.js` (94 336 → 116 890 B), **extraídos del archivo vivo del COPASST y adaptados**, con el LF puro intacto.

**Lo que NO cambió.** Los campos nativos **quedan ocultos pero intactos, con su ID**: `saveTraining()`, `updateTraining()` y `handleExportExcel()` leen y escriben igual que antes (`document.getElementById('trainingType').value` sigue siendo la fuente del tipo). El desplegable es una vista encima del campo, no un reemplazo. El autollenado, que cambia la fecha por fuera del desplegable, llama a `_syncCapPickers()`: sin eso el botón mostraría la fecha vieja y el guardado llevaría la nueva.

**La ventana 06:00–20:00 se lee del input, no se escribe en el código.** La rejilla de horas toma `native.min` y `native.max` y deshabilita lo que queda por fuera; el valor actual **siempre queda alcanzable**. Sin hora (que es opcional) no hay celda activa, así que el menú se abre en la **primera casilla habilitada** (06:00) y la etiqueta dice **"Sin hora"**.

**El Tipo es una lista, no una rejilla.** Sus opciones se **leen del `<select>`** (`Array.from(native.options)`), no se escriben en el desplegable: el menú no puede quedar desactualizado con el campo. El botón muestra el **texto** de la opción ("Seguridad (SST)"), no el valor interno ("sst"), y si el valor que ya tiene el campo no está en la lista, se agrega igual. Las opciones van alineadas a la izquierda.

**El defecto que se corrigió: un token de CSS que no existe hace desaparecer el borde.** El CSS usaba `var(--border-color)`, que **no está en `shared/kair-design-tokens.css`** (el que existe es `--kair-line`) y que en este módulo nadie define: el modal vive en `document.body`, fuera del contenedor con scope. Con un token inexistente la declaración `border` queda inválida en tiempo de valor calculado, el navegador la descarta en silencio y el shorthand deja `border-style: none`: **el botón y el menú se veían sin borde**. Se corrigieron las cuatro apariciones a `var(--kair-line, #e8ebee)`.

**El sello.** `index.html` pide `capacitaciones-logic.js?v=CAP-20261126-v3-pickers-tipo` y el `fetch` del HTML de la vista pide `capacitaciones-view.html?v=CAP-20261126-v3-pickers-tipo`: sin subir el sello, Electron sirve el JS viejo del caché y el cambio no llega a la app.

**Tests.** `main/test-capacitaciones-pickers.js` (121/121, con `_buildMonthGridCap` y `_buildTimeSlotsCap` **extraídos del archivo vivo y ejecutados**, y 21 mutaciones que muerden), `main/test-capacitaciones-tema-894.js` (63/63, los invariantes de tema del módulo intactos).
## 🖋️ Programa de Capacitación (Recursos) — los cuatro filtros de la lista también son desplegables propios, y el `<select>` nativo sigue siendo la fuente de verdad

**El modelo.** Los cuatro filtros del toolbar (años, tipos, estados y meses) vivían en `capacitaciones-view.html`, dentro de un `<label class="k-filter-pill">` con el `<select>` y un `<i class="bi bi-chevron-down">`. La forma era un **pill**: `border-radius: 999px`, `padding: 0.45rem 2rem 0.45rem 0.9rem`, `font-size: 0.8125rem`, `font-weight: 500`. El filtro de **años se puebla por fuera**: `_populateYearFilterFromSheets()` lee las hojas del Excel, arma las `<option>` y pone `yearFilter.value = this.currentYear`.

**Lo que cambió.** Los cuatro `<select>` pasaron a desplegables propios con la variante `cap-dd--filtro`: wrapper `.cap-dd` con `data-cap-dd="yearFilter|typeFilter|statusFilter|monthFilter"`, botón `.cap-dd__toggle` (el texto + el chevron, sin icono, para que el pill no crezca) y menú `.cap-dd__menu`. El `<select>` nativo queda oculto con `display: none` (`cap-dd__native`), **conservando su ID y sus opciones**. El `<label class="k-filter-pill">` se cambió por `<div>`: con el `<select>` dentro de un `<label>`, el label activaba el control que ya no se ve. El chevron del sistema se quitó (el botón ya trae el suyo). El toolbar conserva el aspecto: el botón reproduce el pill nativo (`border-radius: 999px`, mismo padding y mismo tamaño de letra) y el menú scrollea (`max-height: 240px`, el de meses tiene 13 opciones) con `min-width: max(100%, 190px)`.

**La lógica que hubo que generalizar.** Los desplegables ya no viven solo en el modal: `_initCapPickers()`, `_cerrarTodosCap()` y `_syncCapPickers()` buscaban dentro de `#trainingModal`. Ahora trabajan sobre `document`, así que un solo método inicializa los **siete** desplegables (3 del modal + 4 filtros) y el clic fuera cierra también los menús de los filtros.

**Lo que NO cambió.** El `<select>` nativo **queda oculto pero intacto, con su ID**: `applyFilters()` sigue leyendo `typeFilter`, `statusFilter` y `monthFilter` por su ID, y el listener del filtro de años sigue cargando el año con `loadDataForYear(parseInt(e.target.value))`. Al elegir una opción, el desplegable dispara el `change` del `<select>` nativo, así que **el filtro se aplica exactamente igual que antes**.

**La regla de sincronización.** El botón es una vista del campo: cuando el campo cambia por fuera del desplegable (el filtro de años lo puebla el código), hay que volver a pintar el botón. Se resincroniza en los tres caminos: al poblar los años, al poblarlos sin hojas y al crear un programa nuevo.

**El sello.** `index.html` pide `capacitaciones-logic.js?v=CAP-20261126-v4-filtros` y el `fetch` del HTML de la vista pide `capacitaciones-view.html?v=CAP-20261126-v4-filtros`.

**Tests.** `main/test-capacitaciones-pickers.js` (152/152, con 26 mutaciones que muerden y 25 checks para los filtros), `main/test-capacitaciones-tema-894.js` (63/63).
## 🖋️ Inducción y Reinducción (Recursos) — los seis campos también son desplegables propios, y el campo nativo sigue siendo la fuente de verdad

**El modelo.** Los cuatro filtros del toolbar (año y género del dashboard, año y estado del registro) y los dos campos del modal Editar inducción (género y fecha) vivían como controles del sistema operativo: cuatro `<select class="kair-select">` y un `<select id="ind-genero">` más un `<input type="date" id="ind-fecha">`. El módulo define sus **propios tokens** en `.inducciones-container` (no hay bloque de tema propio: el módulo se ve igual en claro y en oscuro).

**Lo que cambió.** Los seis pasaron a desplegables propios con el prefijo `ind-`: wrapper `.ind-dd` con `data-ind-dd`, botón `.ind-dd__toggle` (texto + chevron) y menú `.ind-dd__menu`, con las variantes `ind-dd--filtro` (los cuatro del toolbar), `ind-dd--lista` (el género del modal) e `ind-dd--fecha` (la fecha). Los nativos quedan ocultos (`ind-dd__native`) **conservando su ID y sus opciones**. Nueve métodos nuevos en `inducciones-logic.js`: `_buildMonthGridInd`, `_initIndPickers`, `_abrirInd`, `_cerrarInd`, `_cerrarTodosInd`, `_actualizarLabelInd`, `_syncIndPickers`, `_pintarCalendarioInd` y `_pintarOpcionesInd`.

**La lógica.** Los **cinco campos de lista** leen sus opciones del propio `<select>` nativo (`Array.from(native.options)`): el desplegable no puede quedar desactualizado con el campo. El botón muestra el **texto** de la opción y el campo guarda el **valor**. La **fecha** es un calendario propio de 42 celdas, con mes navegable, "Hoy" y "Limpiar".

**La regla de sincronización.** El botón es una vista del campo: todo lo que cambie el valor por fuera del desplegable tiene que volver a pintar el botón. Se resincroniza en los cinco caminos: `populateAnios()` (el filtro de años se puebla **por código**), `setAnio()`, `clearRegistroFilters()`, el botón "Ver reprobados" y la apertura del modal.

**La corrección que salió de medir.** El cuerpo del modal tiene `overflow-y: auto` y el calendario mide 306 px: como menú `absolute` **se recortaba** (solo 202 px visibles, y los botones "Limpiar" y "Hoy" quedaban fuera de la pantalla). Cuando el menú no cabe ni abajo ni arriba en su scroller, se **suelta** (`position: fixed`) y se mide contra la **ventana**. Y el scroll cierra los menús, como los desplegables nativos.

**Lo que NO cambió.** Los nativos quedan ocultos pero intactos, con su ID: `setAnio()`, `clearRegistroFilters()`, `populateAnios()`, `openIndModal()` y `_onSubmit()` siguen leyendo los seis IDs. Al elegir una opción, el desplegable dispara el `change` del campo nativo, así que **el filtro se aplica y el guardado se comportan igual que antes**. `destroy()` también suelta los listeners globales de los desplegables.

**El sello.** `INDUCCIONES-20261126-v23-pickers` en los **tres** sitios: el `index.html` (el JS), el `fetch` del HTML de la vista y **el link del CSS dentro del propio HTML** (el CSS de este módulo no se pide desde `index.html`).

**Tests.** `main/test-inducciones-pickers.js` (170/170, con 41 mutaciones que muerden y la grilla del mes extraída del archivo vivo y ejecutada), `main/test-inducciones-premium-v2.js` (87/87) y `main/test-inducciones-modal-1093.js` (72/72).
## 🖋️ Servicio de firma electrónica (`firma-service`)
Servicio **separado** del app de escritorio: lo opera Gesstiar S.A.S. y vive en `sgsst-electron-app/firma-service/` (Node, Express, SQLite). Se despliega aparte (tar en `/opt/kair-firma`), expone `https://firma.kair.fyi` por túnel de Cloudflare y tiene su propio manifiesto de evidencias legales (`legal-readiness.json`) y su propio gate de publicación (`scripts/auditar-readiness-legal.js`).
**Lo que cambió el 27-oct-2026 (📦976), que es lo que hay que tener presente:**- **El remitente del enlace puede ser la Empresa.** Cada Empresa puede registrar una cuenta de envío propia (SMTP) en el servicio; la clave se guarda cifrada con la llave maestra y cada cambio deja rastro. El enlace de acceso y el aviso de la firma salen por esa cuenta. **El código de verificación (OTP) sale SIEMPRE desde la cuenta de K+AIR**, porque es el dato de creación de la firma y su custodia no puede depender de la Empresa (art. 2.2.2.47.4 núm. 1 del Decreto 1074 de 2015).
- **El medio personal del código lo confirma el Trabajador.** La Empresa lo registra (lo obtiene del candidato en la contratación) y el Trabajador lo confirma en la pantalla de firma con una declaración de texto fijo, que el servidor exige (422 `MEDIO_OTP_CONFIRMACION_REQUERIDA`) y archiva con fecha, hora y versión del texto.
- **Aprobar el texto y autorizar a publicar son dos decisiones.** `agreement.createVersion` con `activa: true` devuelve **409** si no hay autorización operativa registrada para esa versión **y ese texto** (`gh_firma_aprobaciones_publicacion`, append-only). La autorización operativa la registra el owner por `POST /internal/admin/aprobaciones-publicacion`.

**Documentos legales:** viven en `sgsst-electron-app/legal/` (los originales) y se publican byte a byte en `sitio/` (la copia del sitio). La v1.1 del Acuerdo se arma con `scripts/empalmar-acuerdo-v1.1.js` sobre la v1.0 sellada, y su texto vive en `scripts/fixtures/acuerdo-v1.1.txt` (generado, no versionado) a partir del JSON de cambios.

**Lo que cambió el 31-oct-2026 (la tercera revisión del abogado), que es lo que hay que tener presente:**

- **La v1.4 del Acuerdo está armada y verificada** (73 208 B, `7298a943…490f`) y **espera la aprobación del abogado**: ni aprobada ni publicada. En producción sigue la **v1.0**.
- **El canal de `fecha_terminacion` está implementado en código**: migraciones 052 y 053 (la segunda con disparadores de solo-agregar), servicio `src/services/fechaTerminacion.js`, rutas admin `POST` y `GET /internal/admin/empresas/:id_empresa/fecha-terminacion`, esquema zod y recálculo **acotado** de la conservación. Con 16 pruebas propias.
- **La compuerta de conservación sigue CERRADA, y con ella cerrada el sistema NO aplica el plazo por defecto**: el registro queda retenido con el hold `tabla_supletoria_pendiente_validacion` y **no se calcula fecha de supresión**. La Circular Externa 002 de 2025 **no aplica** a este canal.
- **El Anexo de Nube (v1.0) tiene catorce (14) marcadores sin diligenciar** (cuatro del RNBD y diez de la ficha del canal): solo el owner tiene la evidencia del servidor y de la cuenta de correo. Mientras estén vacíos, ese anexo **no es firmable**.

## 📁 Archivos clave (raíz del proyecto Electron)

| Archivo | Líneas | Propósito |
|---|---|---|
| `main.js` | 21,643 | Backend Electron, handlers IPC |
| `renderer.js` | 7,527 | Lógica de UI principal, navegación |
| `preload.js` | 1,138 | Contratos IPC (electronAPI) |
| `package.json` | 178 | Configuración npm + electron-builder |
| `index.html` | 508 | Punto de entrada HTML |
| `jsdoc.json` | 19 | Config JSDoc (genera doc auto con `npm run docs:generate`) |

---

## 📂 Estructura de carpetas (resumen)

```
sgsst-electron-app/
├── AGENTS.md                  ← este archivo + convenciones para IAs
├── README.md                  ← visión general del producto
├── CONTEXT.md                 ← este archivo
├── CHANGELOG.md               ← historial de versiones
├── package.json
├── main.js                    ← backend
├── renderer.js                ← UI principal
├── preload.js                 ← IPC
├── index.html
├── styles.css                 ← sistema visual K+AIR
├── modules/                   ← 9 módulos, 52 submódulos con UI + 15 placeholder en roadmap
├── renderer/bandeja-integrada/ ← cliente Gmail (iframe)
├── shared/                    ← lógica compartida (Gmail API, etc.)
├── main/                      ← scripts backend (email-sync, db, etc.)
├── components/                ← componentes UI
├── assets/                    ← iconos, imágenes
├── Portear/                   ← Python 3.11.9 embeddable + scripts
├── backup_archivos_originales/ ← respaldo histórico
└── (configuración Electron, scripts auxiliares, etc.)
```

---

## 🆕 Bandeja Integrada (v0.1.120, 📦563)

Cliente Gmail profesional integrado en K+AIR, basado en Gmail API con cache local SQLite. Permite leer, enviar, responder y organizar correos sin abrir Gmail en el navegador.

**Punto de entrada:** botón "Bandeja Integrada" en el header de la app.

**Archivos clave:**
- `renderer/bandeja-integrada/` — index.html + app.js (~3,400 líneas) + styles.css (~3,300 líneas) + data.js (Lucide icons)
- `shared/google-gmail.js` — wrapper Gmail API
- `shared/google-auth.js` — OAuth flow
- `main/email-sync.js` — sync bidireccional
- `main/email-schema-sql.js` — schema SQLite (5 tablas)

**Detalle completo:** ver `AGENTS.md` (sección "🆕 Bandeja Integrada").

---

## 🆕 Menú nativo oculto (v0.1.130, 📦579)

A partir de v0.1.130, la barra de menú nativa de Windows (File / Edit / View / Window / Help) ya no se muestra por defecto.

- **Dev (`npm start`):** oculto por defecto, aparece con tecla **Alt** (estándar Windows)
- **Producción (`.exe`):** oculto TOTAL, ni siquiera con Alt

**Implementación:** `main.js` con `autoHideMenuBar: true` en `BrowserWindow` + `Menu.setApplicationMenu(null)` si `app.isPackaged`.

**Detalle completo:** ver `AGENTS.md` (sección "🆕 Menú nativo de Electron oculto").

---

## 🐍 Python empaquetado (v0.1.80+)

- **Versión:** Python 3.11.9 embeddable
- **Ubicación:** `Portear/python-embed/`
- **Paquetes:** 79+ pre-instalados (pandas, openpyxl, PyMuPDF, etc.)
- **Scripts principales:** `map_directory.py`, `actualizar_ausentismo.py`, `convert_docx_to_pdf.py`, `convert_xlsx_to_pdf.py`, `dashboard_scanner.py`, generadores de actas COPASST/Convivencia.
- **Limitación:** torch excluido (build de ~800 MB → ~450 MB). Si necesitás LLM local, re-habilitarlo manualmente.

---

## 📋 Gestión del Cambio (2.11.1) — las cuatro tarjetas del dashboard ya tienen la card dentro de card

**El modelo.** Este submódulo **no** es un iframe: vive en `modules/gestion-integral/gestion-del-cambio/` y su CSS y su JS se piden desde el `index.html` del shell, con **dos sellos** (`GDC-20261128-v2-cards`). Todo el HTML va embebido en una **string** (`MARCADO`) dentro de `gestion-cambio-v2.js`. El módulo tiene **modo oscuro propio** (tokens `--gdc-*` + bloque `[data-theme="dark"]`) y **NO tiene scroll propio**: los pies bajan al **ancestro scrolleable** con `scrollTo` (**nunca** `scrollIntoView`) y la tabla **destella** (`gdc-kpi-flash`).

**El diseño.** Las 4 tarjetas (Pendientes, Alto riesgo, Activos, Este mes) son **card dentro de card**: la **externa** (`.gdc-kpi--v2`) toma el tono suave (`--gdc-surface-2`, token nuevo) y envuelve a la **interna** (clara, `--gdc-surface`), que lleva rótulo, **valor + chip**, bajada y **curva**; el **pie vive en la externa, fuera de la interna** y es el **botón** (la tarjeta es un `<article>` clicable como atajo).

**Las curvas.** Pendientes por **estado**; Alto riesgo por **área ejecutora**; Activos por **tipo de cambio** (el primero marcado); Este mes por **nivel de riesgo**. Cada serie **suma** el número de su tarjeta. Sin dato = **línea de puntos**, nunca un 0.

**Los filtros de los pies se crearon en la ronda.** "Pendientes" y "Activos" son **grupos** en el filtro de estado (hablan el mismo idioma que la curva) y hay un **filtro de mes** nuevo (`gdc-f-mes`).

**Dos defectos corregidos.** El mes se sacaba con `new Date(ch.fecha)` (el ISO se parsea como UTC: el día 1 caía en el mes anterior) y ahora se **lee del texto**; y las métricas salen de **funciones puras** (`metricasGdc`, `bucketGdc`) que también usa la tabla y los filtros. Test: `main/test-gestion-cambio-cards-v2.js` (94/94 + 10 mordidas) · barrido amplio 87/0.

## 📋 Home de Gestión de la Salud — las tres tarjetas del hero ya tienen la card dentro de card

**El modelo.** Este **home** no es un iframe: vive en `modules/gestion-salud/gestion-salud-home.js` y se pide desde el `index.html` del shell, con **un sello** (`GESTION-SALUD-20261128-v2-cards`). El CSS **no está en una hoja**: el home lo inyecta en su propio `<style>` (scope `.gestion-salud-home`), igual que el home de Recursos. **Tiene scroll propio** (`.gestion-salud-home { overflow: hidden auto; }`).

**El diseño.** Las 3 tarjetas del hero strip (Inducciones, Evaluaciones médicas, Seguimientos) son **card dentro de card**: la **externa** con el tono suave (`--kair-soft`) y el pie, la **interna** (clara, `--kair-card`) con rótulo, **valor + badge**, bajada y **curva**. La **barra de progreso** se fue: el badge dice lo que falta ("N pendientes", "Al día", "Sin datos") y su color avisa (verde / ámbar / rojo / **gris `slate`**, variante nueva). Sin dato = **línea de puntos**, nunca un 0.

**Las curvas son la EVOLUCIÓN de los últimos 12 meses** (en un home la curva **no** es un desglose que sume el número de la card). Exámenes y seguimientos no traían serie: se agregó `mensual[12]` a los dos handlers IPC de `main.js` (campo nuevo, el contrato no se rompe).

**El pie sale solo si el submódulo existe**: Evaluaciones médicas y Ausentismo llevan pie; Inducciones no (es de Recursos).

**Dos defectos corregidos.** El denominador de Seguimientos era el grupo de casos **abiertos** (el "% de cumplimiento" podía dar más de 100 %) y una card **sin pie** dejaba su curva 42 px más abajo que las de al lado (ahora reserva la banda del pie). Test: `main/test-gestion-salud-cards-v2.js` (87/87 + 11 mordidas) · barrido amplio 88/0.

## 📋 Evaluaciones médicas (3.1.4) — las cuatro tarjetas del resumen ya tienen la card dentro de card

**El modelo.** Este **submódulo** no es un iframe: vive en `modules/gestion-salud/evaluaciones-medicas/evaluaciones-medicas-v2.js`, se pide desde el `index.html` del shell con **dos sellos** (`EMO-20261128-v9-cards`) y **inyecta su propio markup** (los **107 ids** del prototipo intactos). El CSS está en su propia hoja (scope `.emo-scope`) y el módulo tiene **modo oscuro propio** (ya existía). **No tiene scroll propio**: el scroll lo lleva el ancestro scrolleable de la app.

**El diseño.** Las 4 tarjetas del resumen (Total certificados · Aptos y vigentes · Requieren atención · Vencidos o no aptos) son **card dentro de card**: la **externa** con el tono suave (token nuevo `--kair-surface-2`) y el pie, la **interna** (clara, `--kair-surface`) con rótulo, **valor + chip**, bajada y **curva**. El pie es el **botón** y vive **fuera** de la interna.

**El reparto.** Las 3 tarjetas de estado son **excluyentes**: Total = Aptos y vigentes + Requieren atención + Vencidos o no aptos. Antes un "por vencer" contaba en dos grupos y la suma no daba el total.

**Las curvas son 4 dimensiones DISTINTAS**, cada una sumando el número de su tarjeta: por **tipo**, por **mes de vencimiento**, por **concepto** y por **área**. Sin dato = **línea de puntos**.

**Los pies filtran EXACTAMENTE** lo de su tarjeta: por eso el filtro de estado ganó 2 **grupos** nuevos (`requieren-atencion`, `vencidos-o-no-apto`). Test: `main/test-evaluaciones-medicas-cards-v2.js` (114/114 + 12 mordidas) · barrido amplio 89/0.

## 📋 Home de Gestión Humana — las tres tarjetas del Resumen ya tienen la card dentro de card

**El modelo.** Este **home** no es un iframe: vive en `modules/gestion-humana/gestion-humana-home.js` con su CSS en la hoja propia del módulo, y se pide desde el `index.html` del shell con **dos sellos** (`GH-20261128-v2-cards`). **Tiene scroll propio** (`.gh-home-scroll`): los pies cambian de tab, no hacen scroll. Los tokens del módulo (incluido el bloque oscuro) viven en `.gh-shell`.

**El diseño.** Las 3 tarjetas del tab Resumen (Contrataciones en proceso · Onboarding completados · Procesos cancelados) son **card dentro de card**: la **externa** con el tono suave (`--bg-color`) y el pie, la **interna** (clara, `--widget-bg-color`) con rótulo, **valor + chip**, bajada y **curva**. El pie es el **botón** y vive **fuera** de la interna. **El hero no se tocó**: como la fila del hero y la de las tarjetas comparten altura, las tarjetas más altas lo estiran un poco, pero su diseño no cambia.

**El chip dice LO QUE FALTA y el tono lo pone el dato**: "N por cerrar" / "Al día", "N finalizados" / "Ninguno finalizado", "N descartados" / "Sin descartes" (gris: 0 cancelados no es una alarma), y "Sin datos" sin contrataciones. 5 tokens nuevos de chips (`--gh-mint-soft`, `--gh-amber-soft`, `--gh-red-soft`, `--gh-slate`, `--gh-slate-soft`).

**Las 3 curvas son la EVOLUCIÓN de los últimos 12 meses** (en un home la curva no es un desglose que sume el número de la card): en proceso por mes de inicio, completados por mes de finalización y cancelados por mes de descarte. **No hubo que tocar el backend**: el home ya cargaba la lista completa de contrataciones y ahora la guarda para las series.

**Los 3 pies van a "Contratación"**, y el de cancelados dice **"Ver Contratación"** porque esa vista no lista los cancelados: el pie no promete lo que la vista no muestra. Test: `main/test-gestion-humana-cards-v2.js` (74/74 + 12 mordidas) · barrido amplio 90/0.
## 📋 Gestión Humana — la sección de Afiliaciones sale del módulo

**La decisión del owner:** la sección **se elimina** (no se fusiona). El dato de EPS, Pensión, ARL y Caja **ya se ve y se edita en la ficha del trabajador** (Base de Personal → pestaña "Afiliaciones"), así que la vista transversal era duplicada. Del módulo salen el tab del nav, la tarjeta del grid, el `case` del switch, el título y la carpeta `modules/gestion-humana/afiliaciones/`. El home queda con **8 áreas** y su conteo "N vistas" **sale de `CARDS.length`** (ya no es un texto fijo).

**Lo que NO se pierde: los 4 certificados en PDF.** La vista tenía dos cosas y solo una era duplicada. Los certificados (EPS, Pensión, ARL, Caja) **no** estaban duplicados: se **reubicaron** en la ficha del trabajador, al lado de cada dato, con los **mismos 4 canales** (`ghListDocumentosAfiliaciones`, `ghSubirDocumentoAfiliacion`, `ghAbrirDocumentoAfiliacion`, `ghEliminarDocumentoAfiliacion`) y la **misma tabla** `gh_documentos_afiliaciones`. **0 backend, 0 migraciones, 0 backfill.**

**Lo que sí se pierde (lo acepta el owner):** la vista transversal (los 5 KPIs de cobertura 4/4 de la plantilla y la tabla de quién falta qué).

**Intacto:** el puente (5 handlers), el schema, el preload, los 8 módulos restantes, Carpetas (lee soportes en lectura, no datos de afiliación) y la base de datos. **Pendiente conocido (preexistente):** en la ficha del trabajador los paneles de "Información Personal", "Datos Laborales" y "Afiliaciones" se muestran **los 3 a la vez** (`.bp-detail-grid { display: grid }` le gana al atributo `hidden`); ya estaba así antes de este cambio y queda para una ronda propia. Test: `main/test-gestion-humana-sin-afiliaciones.js` (74/74 + 12 mordidas) · barrido amplio 91/0.
## 📋 Gestión Humana — se parte en DOS módulos

**La decisión del owner:** el módulo "Gestión Humana" deja de existir como nombre de módulo y queda en **"Selección y Contratación"** (frente de entrada: Resumen · Dashboard · Contratación · Firma electrónica) y **"Gestión del Personal"** (la vida del trabajador: Resumen · Dashboard · Base de Personal · Carpetas · Vacaciones · Permisos y Estados · Comunicación). "Gestión Humana" **sigue siendo el rótulo de la sección** del sidebar; deja de ser clave en el código.

**El andamiaje (Fase A).** El nombre nuevo es clave en **6 lugares** y si uno queda atrás el módulo no aparece: `SIDEBAR_BUTTONS` (su entrada + icono), `SIDEBAR_SECCIONES.modulos`, `ALL_SUBMODULES`, `MODULOS_VALIDOS` (backend), `MODULOS_USUARIO` y `MODULOS_POR_ROL["Recursos Humanos"]` (modal de permisos) y el dispatch (`showModuleHome` / `showSubmoduleContent`). Las **dos listas de módulos (backend y modal) son idénticas**: el backend rechaza lo que el frontend manda si divergen.

**La migración de permisos** (idempotente, dentro de `initDbOnce`): 2 `INSERT OR IGNORE ... SELECT` + 1 `DELETE`. Quien tenía "Gestión Humana" recibe los dos con el mismo `permitido`, la fila vieja se borra y **lo que un admin puso a mano no se pisa**.

**El filtro normativo:** los dos módulos se reapuntan al **número 2**, que es el que tomaba el módulo viejo por coincidencia parcial. Sin eso, "Selección y Contratación" no coincidía con ningún patrón y **desaparecía del sidebar sin error**. El comportamiento por escenario se conservó tal cual (el módulo viejo tampoco aparecía en el SIMPLIFICADO).

**El home es UNO SOLO, parametrizado:** `GH_PERFILES` declara las vistas de cada módulo; de ahí salen el nav y el grid de áreas, y el título y el breadcrumb dicen el nombre del módulo. "Selección" **todavía no existe** (es la Fase B). Test: `main/test-gestion-humana-dos-modulos.js` (35/35 + 13 mordidas) · barrido amplio 92/0.

## 📋 Gestión Humana — la vista "Selección" y el tablero de candidatos

**Una subclase, no una copia.** `SeleccionComponent extends ContratacionComponent`: el pipeline de 6 pasos, el modal de detalle, los soportes por paso y el alta **ya existían**; lo único que cambia es el **ámbito**, y está en un hook: `_scopeFilter(c)` (la base: etapas 4 a 6 + completados; la subclase: etapas 1 a 3 en proceso). **0 backend** — `gh:list-contrataciones` ya devuelve `pasoActual` y, por paso, su booleano y su fecha. El **alta del proceso nace en Selección** (el pipeline arranca en el paso 1, que es el memo), así que "Contratación" ya no ofrece el botón ni lo promete en sus mensajes de vacío.

**El tablero:** 3 columnas (una por etapa), contadores, y tarjetas con los datos del candidato y el **estado de las 3 etapas con su fecha**. El test lee las columnas **del HTML real** (si la vista pierde una, el test cae). Test: `main/test-gestion-humana-seleccion.js` (29/29 + 12 mordidas).

## 📋 Gestión Humana — el Dashboard se parte por módulo

**Un solo `DashboardComponent` que bifurca por `this.moduleName`.** El módulo 1 muestra **métricas de ingreso** (6 KPIs y 4 charts nuevos: Candidatos por Etapa, Pipeline de Contratación, Procesos por Estado, Ingresos por Mes); el módulo 2 sigue con personal y ausencias. Cada uno muestra **los accesos rápidos de su módulo** y **pide solo las fuentes que usa** (antes se pedían las 4 siempre y "vacaciones" se descartaba). La fila de charts que no toca se oculta con `style.display`, no con `[hidden]` (la fila es un grid de autor). Test: `main/test-gestion-humana-dashboard-modulos.js` (28/28 + 10 mordidas).

## 📋 Gestión Humana — la costura del paso 5 y los enlaces que cruzan

**El bus valida el destino.** `gh-shell-navigate` ya no monta cualquier vista: el home solo navega a vistas de **su perfil** y, si le piden una de otro módulo, no navega y le dice dónde está. Las **vistas transversales** (la ficha del trabajador) son la excepción y están declaradas a mano.

**El paso 5 (Afiliaciones) lleva "Ir a la ficha del trabajador"**: es la costura (la marca vive en el pipeline del módulo 1 y el dato en la ficha del módulo 2). El botón aparece si el proceso tiene `trabajadorId`, cierra el modal y abre la ficha 360° del trabajador — un componente (`TrabajadorDetalleComponent`) que **ya existía en el repo pero nadie montaba**. Test: `main/test-gestion-humana-costura.js` (16/16 + 8 mordidas).

**Las cinco rondas (andamiaje, Selección, dashboard, costura y Resumen) quedan commiteadas** en 📦1135-1139 y **pusheadas** a `origin/Dev-Port`.

## 📋 Gestión Humana — el Resumen también es de un módulo

**Cada módulo tiene su Resumen.** El módulo 1 ("Selección y Contratación") mide el **ingreso**: hero "El ingreso, bajo control" con los procesos en curso y sus 3 tarjetas de pipeline. El módulo 2 ("Gestión del Personal") mide **la vida del trabajador**, con 3 tarjetas propias y **0 backend**: **Trabajadores afiliados** (EPS + pensión + ARL + caja; el chip dice cuántos les falta), **Expedientes completos** (de los KPIs globales de `gh:list-expedientes`) y **Ausencias registradas** (vacaciones + permisos de los últimos 12 meses).

**El atajo del pie pasa por el camino validado y el home tiene blindaje.** El pie de cada tarjeta asignaba `currentView` directo (sin pasar por el bus de la 📦1138): desde el módulo 2 se entraba a "Contratación", que es del módulo 1, y el home la montaba sin mirar el perfil. Ahora el pie usa `_irAVista` (si la vista es ajena, no navega y avisa dónde está) y `_renderViewInto` **nunca monta una vista que no sea del perfil** (vuelve al Resumen con el aviso). Cada módulo pide **solo las fuentes que usa**: el 1, el pipeline; el 2, padrón + expedientes + vacaciones + permisos.

**La serie de 12 meses se calcula una sola vez:** la serie con filtro por estado delega en la general. Test: `main/test-gestion-humana-resumen-modulos.js` (25/25 + 8 mordidas).

## 📋 Gestión Humana — los `hidden` que no escondían (la ficha del trabajador)

**El `[hidden]` del navegador es estilo de agente.** Una clase de autor que define `display` lo sobrepasa, así que el atributo `hidden` deja de esconder. En `base-personal/index.css` faltaba la regla `[hidden] { display: none; }` en 4 clases (el módulo ya la tenía en `.bp-modal` y `.bp-actions-dropdown__menu`): el modal de la ficha mostraba **los 3 paneles a la vez**, el **menú de Sede quedaba abierto** encima de la tabla y en el modo ver se veían el nombre con sus inputs y los 3 botones. Fix: 4 reglas (`.bp-detail-grid`, `.bp-sede-dropdown__menu`, `.bp-detail-header__name`, `.bp-detail-header__actions`); la del header va **después** de `.bp-detail-header__name[data-edit]` porque empatan en especificidad. **El JS no se tocó**: `p.hidden = true` sí pone el atributo en el DOM. Test: `main/test-gestion-humana-ficha-paneles.js` (11/11 + 6 mordidas), con un **barrido** que exige que toda clase con `display` de autor que se esconde con `hidden` tenga su regla.

## 📋 Gestión Humana — el Dashboard de Selección y Contratación con las cards del Panel de Control

**La evolución (no un calco).** El módulo **ya tenía** el diseño "card dentro de card" en su propio Resumen (`.gh-metric--v2`, la 📦1132): rótulo, valor + chip, bajada, curva de 12 meses y pie "Ver detalle" que es el botón. El Dashboard era el único que seguía con la barra vieja de 6 KPIs. El CSS del Panel de Control está scopeado bajo `.kair-premium` y el módulo **no tiene** ese scope: traerlo habría arrastrado el tema entero del Panel. La evolución es **reusar el lenguaje del propio módulo** (0 reglas de CSS nuevas) y que las dos pantallas del módulo se vean como una.

**Una sola implementación de la ventana de 12 meses.** La ventana, la curva y el marcado de la card viven en el helper nuevo `modules/gestion-humana/shared/kpi-cards.js` (`window.GHKpiCards`); el Resumen delegó en él y el Dashboard lo usa (si se duplica, cada vista cuenta los meses por su cuenta y las curvas dejan de coincidir — trampa 293).

**Las 3 cards del módulo de ingreso.** "Procesos de ingreso" (curva real de los iniciados por mes, `createdAt`), "En proceso" (**sin curva**: es el estado de hoy y la base no guarda el histórico de estados, así que dibuja la línea de puntos, nunca un 0 inventado) y "Completados" (curva real de los cerrados por mes, `s400Fecha`). Los 6 números de la barra vieja siguen todos a la vista: el total es el valor y el desglose, los de esta semana y los cancelados van en el chip y en la bajada. El pie usa el bus del módulo (`gh-shell-navigate`), así que el home valida que la vista sea de su perfil. El módulo de "Gestión del Personal" **no cambia** (decisión del owner). Test: `main/test-gestion-humana-dashboard-cards-v2.js` (33/33 + 9 mordidas) · batería amplia 97/0.
## 📋 Gestión Humana — las cards del Dashboard, a la mitad de alto

**La compactación (📦1143).** Las 3 cards del Dashboard de "Selección y Contratación" bajaron de **230 px a 122 px** de alto (medido en el navegador), con todo dentro cuadrado y sin que nada se desborde. La causa del alto no era solo el aire: **la curva se estiraba con el ancho** (el CSS pone `width:100%` + `height:auto` sobre un viewBox de 200x34, y en el Dashboard la card es el doble de ancha que en el Panel).

**Dos piezas, y el CSS del módulo intacto.** (1) **La curva plana**: el alto del viewBox es ahora un **parámetro** del helper (`spark(serie, id, alto)`); el Resumen sigue con 34 y el Dashboard pide 12, con el padding vertical y los radios escalados con el alto (para que el punto final no se salga). Sin `preserveAspectRatio`: la curva no se deforma. (2) **La variante compacta** vive en el CSS **del Dashboard** (`.db-kpi-cards`), no en el del módulo: el Resumen conserva su card alta y su curva de 34.

**La trampa (297).** Una variante que reescribe reglas de otro CSS tiene que **ganarle por especificidad**: el prefijo de scope NO suma. Las reglas del módulo son `.gh-metric.gh-metric--v2 .gh-metric__inner` (3 clases) y la variante tiene que llevarlas a 4 (`.db-kpi-cards .gh-metric.gh-metric--v2 .gh-metric__inner`). Con 2 el módulo gana y la card no se compacta: el síntoma es silencioso (el HTML se ve igual y el aire no se mueve). Test: `main/test-gestion-humana-dashboard-cards-compactas.js` (19/19 + 9 mordidas).
## 📋 Gestión Humana — Selección y Contratación también con las cards del módulo

**Las dos vistas del pipeline tienen las cards del módulo (📦1144).** "Selección" y "Contratación" dejaron la barra vieja de 4 números y ahora pintan **4 cards** cada una (card dentro de card, curva de 12 meses, chip y pie), con la curva **compacta** que usa el Dashboard. Los 4 números de la barra siguen todos a la vista y cada curva cuenta **la fecha de su etapa** (memo, contacto, exámenes, documentos, afiliaciones, S400, fecha de ingreso): son datos reales, no inventados.

**Cada pantalla cuenta su propia historia.** El Dashboard cuenta el pipeline completo (entra → está → sale); "Selección" cuenta las etapas 1 a 3 (memo → contacto → exámenes) y "Contratación" las etapas 4 a 6 (firma → afiliaciones → activación) más los completados. Por eso su card "En proceso" cuenta **solo las etapas 4 a 6**: el número tiene que cuadrar con el tablero de abajo (decisión del owner).

**El pie lleva a la sección de la misma pantalla.** En el Dashboard los pies cambian de vista (por el bus `gh-shell-navigate`); en estas dos el pie **baja** a la columna o al bloque que explica ese número y lo marca un instante (`gh-destacado`, 1,4 s). El contrato de la card (trampa 296) dice que el pie es el botón, no su destino: eso lo decide quien la pinta (trampa 298).

**El CSS compacto vive una vez.** Está en `modules/gestion-humana/shared/kpi-cards.css` (lo usan las 3 pantallas) y el grid es `repeat(auto-fit, minmax(240px, 1fr))`: el mismo sirve para las 3 cards del Dashboard y para las 4 de cada vista. El CSS compartido del módulo (`gh-metric--v2`) no se toca: el Resumen conserva su card alta. Test: `main/test-gestion-humana-vistas-cards-v2.js` (27/27 + 8 mordidas).
## 📋 Convenciones críticas

### Convención de commits (OBLIGATORIO)

Formato vigente, verificado con `git log` el 2026-10-03:

```
📦<n | rango>[-fix] # <tipo>(<scope>): <síntoma que vio el usuario, minúsculas, sin punto>
```

- Ejemplos reales: `📦850-851 # feat(bandeja): columna lateral plegable`, `📦829-fix # fix(dashboard): …`
- **`<n>` NO es secuencial.** Se reutiliza un número con sufijo `-fix` (`📦829-fix`, `📦825-fix`)
  y se agrupan varios paquetes con guion (`📦850-851`, `📦826-833`).
- **El tipo conventional SÍ se usa** (`feat`, `fix`, `chore`, `refactor`, `polish`) con scope.
- Esta sección decía antes lo contrario y que el último número era `📦579`; ya van 850+. **Verificá
  con `git log -15` antes de cada commit**: la convención de este repo cambió varias veces.

### Reglas de código

Verificadas contra el código el 2026-10-03. Donde cambió algo, se dice por qué.

- **`const` y `let` en código nuevo; el legacy con `var` se deja quieto.** Esta sección decía
  "var (no let/const)", y es falso: `main.js` tiene 2 608 `const` y 459 `let` contra 352 `var`, y
  `renderer.js` 528 `const` contra 118 `var`. Los archivos viejos (`bandeja-integrada/app.js` con
  838 `var`) son los que quedaron en `var`.
- BEM con prefijo `kair-` para CSS. **Antes de inventar un nombre, grepeá**: `.kair-panel` y
  `.kair-block__panel` colisionan.
- Vanilla JS sin frameworks. Sin Tailwind.
- Exports a `window.X = X` al final de cada archivo.
- NO commitear sin OK explícito del owner ("dale" / "OK" / "commit" / "perfecto").

#### 🔴 Dos reglas de esta sección eran inventadas y ya se quitaron

Decían "SIEMPRE escapar HTML con `KairUI.esc()`" y "SIEMPRE formatear fechas con
`KairHelpers.formatDate()`". **Ninguna de las dos funciones existe en el repo** (búsqueda sobre
todo el código, 0 archivos). Un modelo que hubiera seguido la regla habría escrito una llamada a
una función inexistente y la vista se habría caído con `ReferenceError`.

**Lo que sí existe para escapar texto:** cada módulo tiene su propio helper. La Bandeja Integrada
usa `el()` (`renderer/bandeja-integrada/app.js`). Buscá el helper del módulo que estés tocando en
lugar de asumir uno global — y si no existe, crealo local.

**Regla que sí aplica:** nunca inyectes texto del usuario con `innerHTML` sin pasar por el helper
de escape del módulo.

**Detalle completo de convenciones:** ver `AGENTS.md` y `../PROMPT.md`.

---

## 🚀 Comandos principales

```bash
# Desarrollo
npm start

# Build (producción)
export GH_TOKEN=<tu_token>     # ⚠️ NUNCA commitear el token
npx.cmd electron-builder --win --publish=always

# Documentación API (JSDoc)
npm run docs:generate          # genera en ./docs-api/

# Debug
npm run debug
```

⚠️ **PowerShell:** usar `npx.cmd` (no `npx`) para evitar bloqueos de execution policy.

**Tiempos de build (v0.1.83+):** 8-12 min, ~450 MB.

---

## 🧰 Puesta a punto desde una PC nueva (verificado 2026-10-05)

Un clon recién hecho **no** arranca sin esto. Ninguno de los tres pasos es opcional.

| Paso | Por qué |
|---|---|
| `git config --local core.autocrlf false` y renormalizar | El instalador de Git deja `core.autocrlf=true` en config de **sistema** y convierte a CRLF los **2277** archivos que el repo guarda en LF. `git status` **no lo detecta** |
| `npm install --ignore-scripts` | `better-sqlite3` es nativo y se compila contra el Node del sistema, que **no es** el runtime de la app |
| `npm rebuild better-sqlite3 --runtime=electron --target=37.10.3 --disturl=https://electronjs.org/headers` | La app corre dentro de Electron 37.10.3 → Node 22.21.1, **ABI 136** |

**Renormalizar** — el paso que casi nadie hace, y sin el cual los tres anteriores no alcanzan:

```powershell
git reset          # sin stat-cache: recién ahora Git ve los 2277 distintos
git checkout -- .  # restaura byte a byte el EOL que el repo pide
```

`git checkout-index -a -f`, `git update-index --really-refresh` y `git read-tree --reset -u` **no
reparan nada**: los tres reportan 0 cambios porque el stat-cache sigue diciendo que todo coincide.

**Verificar de verdad** — `npm install` salir con 0 no significa que la app abra la base:

```powershell
$env:ELECTRON_RUN_AS_NODE = "1"
.\node_modules\electron\dist\electron.exe -e "const D=require('better-sqlite3');const db=new D(':memory:');console.log('OK',process.versions.electron,db.prepare('select sqlite_version() v').get().v)"
```

Esperado: `OK 37.10.3 3.49.2`.

### 🔑 Lo que no viaja con el repo

| Falta | Dónde vive | Qué pasa si no está |
|---|---|---|
| `kair.db` | `%APPDATA%\sgsst-electron-app\` (**fuera** del repo, se crea sola la primera vez) | La app abre pero **vacía**. Los datos no se recuperan del repo: hay que copiar un backup |
| `.env` | `sgsst-electron-app\.env` (gitignored) | Solo falla el OAuth de Google Calendar. El resto de la app arranca |
| `python-embed/` | `Portear/python-embed/` (no se sube al repo; se prepara con `scripts\prepare-python-embed.bat`) | **El build se detiene** si no está o no sirve: `build.beforePack` → `main/_verificar-runtime-python.js`. Sin runtime, el instalador sale sin él y quedan muertas las incapacidades, las actas y los indicadores |
| `INTERNAL_API_KEY` | variable de entorno del `firma-service` | Los tests de firma fallan al levantarse |

---

## 🔐 Seguridad — credenciales

**NUNCA** commitear credenciales. Todas en `.env` (local, no en repo):

- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `GH_TOKEN` (para publish)

Si por error commiteás un secret, rotar inmediatamente y usar `git reset + cherry-pick` con sed-replace (hay memoria de esto en commits anteriores).

---

## 📞 Recursos

- **Repo:** https://github.com/Reivaj640/SG-SST-E
- **Releases:** https://github.com/Reivaj640/SG-SST-E/releases
- **Branch activo:** `Dev-Port` (production-ready), `Dev` (legacy)
- **Owner:** Javier Robles F. (Prof. SG-SST - Esp. Gerencia de Proyectos)

---

## 🗺️ Roadmap (visión del producto)

> Esto es **hacia dónde va el producto**, no qué hay que hacer la próxima semana.
> El trabajo inmediato y lo que quedó pendiente están en [`Historial.md`](../Historial.md).
> Las dos listas se cruzaban y se contradecían; esta demarcación es la que manda.

- **Corto plazo:** Bandeja Integrada v2 (Calendar write, templates, snooze real)
- **Mediano plazo:** tests automatizados, CI/CD, backups de kair.db
- **Largo plazo:** SaaS-ificación (Bandeja web con Next.js + PostgreSQL)




Detalle histórico en `CHANGELOG.md` y en los commits del repo.





---





**Mantenimiento:** actualizar con cada cambio arquitectónico mayor. Si un dev/IA toca algo grande, agregar entrada en `CHANGELOG.md` + commit `📦<n>` con descripción clara.

## 📋 Gestión Humana — las cuatro pantallas del módulo de Personal con las cards del módulo

**Las 4 pantallas tienen las cards del módulo (📦1145).** El owner cambió la decisión de la 📦1142: el módulo de "Gestión del Personal" ya no usa la barra de números planos. El Dashboard quedó con **3 cards con la historia** (Total personal / Ausencias de hoy / Vacaciones registradas), Vacaciones con **4**, Permisos y Estados con **5** y Comunicación con **4**.

**La regla de las curvas.** Cada curva cuenta **la fecha de SU hecho**: las altas del personal (`fechaIngreso`), las solicitudes y las aprobaciones de vacaciones, la fecha de inicio de cada tipo de permiso, la publicación de cada anuncio y el `createdAt` de cada mensaje. Un estado de HOY (las ausencias de hoy, "por notificar a cliente") **no se inventa**: dibuja la línea de puntos (trampa 269).

**El pie lleva al dato de la misma pantalla.** En Vacaciones y Comunicación el pie **cambia el tab**; en Permisos deja la lista en el **filtro** que explica ese número; en el Dashboard va a una **vista hermana del módulo** por el bus (trampa 292). El "bajar y marcar" es uno solo: `GHKpiCards.irA(contenedor, ancla)` (trampa 298).

**El grid tiene un modificador para las 5 cards.** El grid compartido bajó a `minmax(220px, 1fr)` y la vista de Permisos lleva `gh-cards--5`: 5 en una fila, o 3 + 2 si no caben.

**La trampa (299).** El mínimo del grid se calcula con la vista de MÁS cards: con 240 px, las 5 cards de Permisos quedaban 4 + 1 (una huérfana con un hueco al lado). Y la maqueta tiene que montar la pantalla como la app: si el JS pone la clase del grid, la maqueta también.

## 📋 Gestión Humana — el Dashboard de "Gestión del Personal" sin accesos rápidos

**La fila de accesos rápidos ya no está en el módulo de personal (📦1146).** El owner la quitó: repetía el camino que las 3 cards de arriba ya hacen por su pie. Se oculta la sección entera (con su título). El módulo de "Selección y Contratación" conserva los suyos.

**Los números de la fila viven ahora en las cards.** El total, en la card "Total personal"; los permisos activos y los de vacaciones, en la bajada de "Ausencias de hoy". El atajo a "Comunicación" se pierde: esa vista se entra por la pestaña del módulo.

## 📋 Entorno — la batería global vuelve a 100 verdes (📦1147)

**Los 3 rojos eran del ENTORNO, no del código (📦1147).** Eran los mismos que llevaba varias rondas documentados como "de entorno": uno por el Python embebido y dos por el binding nativo de `@napi-rs/canvas` que necesita `pdfjs-dist`. Ningún test estaba roto: faltaban dos piezas en la máquina.

**El Python embebido no tenía la biblioteca estándar.** En la distribución *embeddable* de Python la stdlib no está suelta en disco: viaja **comprimida dentro de `python311.zip`**, en la raíz del intérprete. Sin ese archivo el intérprete arranca pero no importa nada, y el guard `pythonTieneDependencias` (`main/python-deps.js`) dice `SIN_DEPENDENCIAS` aunque `Lib\site-packages` tenga `pandas` y `openpyxl` (el error que ve es de codificación, `codigo null`, no de paquete). Se copió el `python311.zip` del zip oficial 3.11.9 a `Portear/python-embed/`. Esa carpeta está en `.gitignore`: **no entra al commit**, viaja al instalador por `build.extraResources`, y en cada máquina nueva hay que correr `scripts\prepare-python-embed.bat`.

**Una dependencia transitiva ANIDADA no es una declaración.** `@napi-rs/canvas` la usa `pdfjs-dist` y, por lo tanto, el **proceso principal** de la app (`main/gh-render-plantilla.js`); npm la había dejado anidada en `node_modules/pdfjs-dist/node_modules/`, y esa ubicación depende de la versión de npm. Ahora está en `dependencies` (no en `devDependencies`) y su binding nativo sigue saliendo del asar por `build.asarUnpack` (`**/node_modules/@napi-rs/canvas*/**`).

**El estado.** Batería global: **100 verdes / 0 rojos** (antes 97/3). El commit 📦1147 es **solo** `package.json` + `package-lock.json`: no se tocó código de la app.

## 📋 Gestión Humana — el seguimiento de procesos de selección según ST-09 (📦1152)

**La vista "Selección" ya no es una subclase de "Contratación" (📦1152).** La ronda anterior (📦1151) había resuelto ST-09 al revés (7 columnas nuevas en `contrataciones`); el owner entregó la guía de nuevo y se reimplementó al pie: el seguimiento es un **dataset propio** con dos tablas nuevas (`sel_aspirantes` y `sel_eventos`), sus 7 etapas, sus 4 KPIs, su tablero de 6 columnas con arrastre y su expediente con la línea de tiempo. El bridge vive en `main/seleccion-seguimiento-bridge.js`.

**El plan y las decisiones.** `docs/plans/2026-12-02-seguimiento-seleccion.md`. El owner confirmó los 3 supuestos del cap. 2.3 (`APTO` = puntaje, `ESTADO` = próximo contacto, `EXA-dd-mm` = exámenes programados), pidió que la Fase 3 (tablero) entrara en la ronda y fijó el WhatsApp con prefijo de Colombia (`wa.me/57`).

## 📋 Gestión Humana — la baja lógica con motivo y el modal que ya no se cierra solo (📦1153)

**Borrar un aspireante ya no borra nada: lo da de baja (📦1153).** El borrado era físico y sin motivo. Ahora la baja es **lógica**: tres columnas nuevas en `sel_aspirantes` (`eliminado_en`, `eliminado_por`, `motivo_baja`) con sus migraciones idempotentes, motivo obligatorio (7 motivos; "Otro" exige detalle), autor tomado de la sesión, fecha, y un canal nuevo `restaurarAspirante` que devuelve el aspireante al listado activo. El bridge pasó de 9 a **10 canales**. Un dado de baja no se edita ni avanza, el import no lo resucita y el export lo excluye; el botón **Dados de baja (N)** de la toolbar muestra esa lente.

**Ningún modal de la vista se cierra sin permiso (📦1153).** El owner perdió un formulario porque el modal se cerraba con un clic por fuera del cuadro, con un arrastre que terminaba afuera o con Escape. Los 7 modales de Selección y Contratación ahora **preguntan antes de cerrar** (clic por fuera, arrastre, X, Cancelar y Escape), con "Seguir editando" y "Cerrar sin guardar"; Guardar cierra directo. El mismo patrón sigue en otros módulos (vacaciones, permisos, contratación, documentos, ausentismo): un clic por fuera sigue descartando lo escrito ahí.

**El estado.** Test propio de la vista: **219/219 checks + 25 mordidas**. Batería global: **102 verdes / 0 rojos**. Barrido CJK/EOL: **0**. La migración de las 3 columnas **ya corrió en la base real** (verificado sobre una copia: `integrity_check: ok`).

## 📋 Gestión Humana — el expediente y los modales por encima del header (📦1155)

**El expediente ya no se ve cortado por el header ni pegado al borde superior (📦1155).** El owner lo reportó con una captura de su app real. Eran dos causas: el expediente vivía dentro de `#gh-shell` (`position:absolute; z-index:1`), así que el header de la app (`z-index: 200002`) se pintaba encima y le tapaba los primeros 57 px; y el overlay solo centraba en horizontal, con la tarjeta pegada arriba (y=24 en una ventana de 780 px).

**Cómo quedó.** El expediente se crea en `document.body` (`_panelExpediente()`) con `z-index: 200004` y los modales con `200006`; el overlay centra con `display:flex` + `margin:auto` en la tarjeta (centra cuando cabe y arranca arriba cuando no cabe), con `.selg-exp[hidden] { display:none }` y `width:100%` para conservar el ancho de 1120 px. Los sellos `?v=` de la vista pasaron a `GH-20261203-centrado1155`.

**El estado.** Test propio de la vista: **229/229 checks + 30 mordidas** (5 nuevas de esta ronda); batería global **102 verdes / 0 rojos**; barrido CJK/EOL **0**. App real por CDP: tarjeta centrada en 1920×780 (y=130 de 780, ancho 1120), header por detrás del fondo oscuro, modal y pregunta de cierre por encima, drawer intacto en 900×700 y tarjeta desplazable en ventana baja.

**Lo que sigue pendiente.** (1) El **push** de los commits de la 📦1153 y la 📦1155. (2) El mismo arreglo del modal (el clic por fuera que descarta lo escrito) en vacaciones, permisos, contratación, documentos y ausentismo. (3) Revisar si el backdrop propio de Contratación (`.ct-modal-backdrop`, `z-index: 9999`) también queda bajo el header.

## 📋 Evaluación de la Salud — el certificado de aptitud del PDF se lee completo (📦1159)

**El certificado que entrega la IPS ya se lee entero (📦1159).** El extractor del módulo 3.1.4 (`main/evaluaciones-medicas-bridge.js`, `extraerDatosCertificado`) solo conocía el formato viejo de Comfamiliar Atlántico. El formato nuevo cambió el rótulo de la fecha, pasó el tipo de evaluación a casillas, dejó el nombre y la cédula en la misma línea y cambió el rótulo del concepto: de los 8 campos, 3 salían bien, 4 vacíos y 1 contaminado. Ahora lee los dos formatos y, cuando algo no se puede leer, lo deja **vacío** y lo reporta en `faltantes`.

**El aviso vive dentro del modal (📦1159).** El resultado de adjuntar y el de leer el PDF ya no son toasts flotantes: se pintan en una caja dentro del modal (`.emo-kair-lectura`), al lado del botón de adjuntar, y el aviso nombra **qué se leyó y qué quedó sin leer**. El sello del módulo pasó a `EMO-20261204-v11-lectura-pdf-ui`.

**El estado.** Test propio nuevo `main/test-evaluaciones-medicas-certificado-1159.js`: **59/59 checks + 13 mordidas**, con la vista montada en un DOM real (jsdom); los otros tests del módulo **114/114** y **96/96**; batería global **199 verdes** con los mismos 4 "con fallos" de siempre (3 falsos rojos del runner + 1 real preexistente en `test-cache-bust-anexos-1083.js`); barrido CJK/EOL **0**. El PDF real del owner, pasado por el handler real: **8/8 campos** y `faltantes` vacío.

## 📋 Evaluación de la Salud — el certificado de otra empresa no se guarda en esta (📦1160)

**Un certificado de otra empresa ya no se archiva como si fuera de esta (📦1160).** Antes el lector ignoraba la sección "2. DATOS DEL EMPLEADOR" del PDF y el registro se guardaba con `empresa_id` = la empresa **activa**: el reporte contaba un certificado ajeno como propio, sin aviso. Ahora el puente resuelve de qué empresa es el trabajador contra **dos fuentes** — la base de personal (`base_personal`, con `empresa_id` y `empresa_usuaria`: la fuente de verdad) y el PDF — y el guardado **se bloquea** si el trabajador es de otra empresa. El puente también lo rechaza (`EMPRESA_DISTINTA`): el bloqueo no depende solo de la vista.

**Cada certificado deja anotada la empresa del trabajador (📦1160).** Columna nueva `empresa_trabajador` en `evaluaciones_medicas_certificados`, con su migración idempotente (`MIGRATIONS_SQL`, aplicada por `main.js` al abrir la base). El detalle del certificado muestra "Empresa del Trabajador".

**El aviso vive dentro del modal (📦1160).** El veredicto de empresa se pinta en su propia fila de la caja de lectura, en tono rojo, y el botón "Guardar y Archivar" queda **apagado** (`opacity .55`). El nombre de la empresa se compara **por tokens**: sin tildes, sin NIT, sin S.A.S. y sin las palabras que no distinguen una empresa de otra. El sello del módulo pasó a `EMO-20261204-v12-empresa-trabajador`.

**El estado.** Test propio nuevo `main/test-evaluaciones-medicas-empresa-1160.js`: **46/46 checks + 8 mordidas** (6 del puente + 2 de la vista), con la vista montada en un DOM real; los otros tests del módulo **114/114**, **59/59** y **96/96**; batería global **203 tests, 199 verdes** con los mismos 4 "con fallos" de siempre; barrido CJK/EOL **0** (10 archivos en LF). El PDF real del owner por el handler real: **10 campos leídos**, "ASEPLUS CARIBE S.A.S" sin el NIT; con la empresa activa ASEPLUS no bloquea y con cualquier otra sí.

**Lo que sigue pendiente.** (1) El **push** de los commits de la 📦1159 y la 📦1160 (los de la 📦1156 a la 📦1158 ya están en `origin/Dev-Port`). (2) Los dos cabos del release v0.1.254: mover el tag `v0.1.254` al commit del bump (`5c840cef`) y subir el `K-AIR-Setup-0.1.254.exe.blockmap`, que existe en `dist` pero no está en el release. (3) **Contratación (📦1161)** con desplegables propios y calendario propio. (4) Decidir si **3.1.6 (remisiones)** se arregla en su propia ronda: hoy su guard mira solo "No. Identificación" y "Fecha de Atención", y arreglar solo la fecha haría pasar el guard y generaría documentos con `NINGUNO`.

## 📋 Gestión Integral — los errores de consola del Plan y de las hojas quedan corregidos (📦1161)

**Las hojas de un HTML inyectado apuntan a la raíz de la app (📦1161).** Los portales del Plan de Trabajo y de Rendición de Cuentas se meten en la página con `innerHTML`: quedan en el **documento principal**, así que sus rutas relativas se resuelven contra la raíz de la app y no contra su carpeta. Con `../../../assets/css/x.css` el navegador pedía `/C:/assets/css/x.css` (`ERR_FILE_NOT_FOUND`). Ahora esos 4 HTML apuntan a `assets/css/...`; los que viven en un iframe o en su propia ventana **conservan** su ruta, porque ahí es la correcta.

**El renderer resuelve las rutas contra el archivo, no contra el documento (📦1161).** `resolverUrlContraArchivo` (en `renderer.js`) resuelve la ruta **cruda** (`getAttribute`) de las hojas y de los scripts contra la URL del archivo del que se trajeron. Es lo que hace que el `informe-pri-builder.html` funcione inyectado en el portal de Ausentismo **y** abierto en su propia ventana, que son dos contextos con bases distintas.

**El guardado del plan usa el nombre real del archivo y avisa el motivo (📦1161).** Antes armaba el nombre a mano con `.xlsx` (el archivo del cliente es `.xls`): el guardado moría con "Archivo no encontrado" y el error salía como `Uncaught (in promise)` mientras el cambio se perdía en silencio. Ahora usa el nombre que ya se leyó, atrapa el fallo y el aviso dice **por qué** no se pudo guardar. Y `main.js` rechaza un `.xls` con un motivo entendible **antes** de tocar el archivo (ExcelJS solo escribe `.xlsx`).

**El estado.** Test propio nuevo `main/test-plan-trabajo-guardado-1161.js`: **24/24 checks + 11 mordidas**, con el JS real del módulo ejecutado en un `vm` y el resolver del renderer ejecutado de verdad; verificación de links: **12 resueltos contra disco, 0 rotos**; barrido CJK/EOL **0** (8 archivos, cada uno con su EOL); batería global **204 tests, 200 verdes** con los mismos 4 "con fallos" de siempre.

**Lo que sigue pendiente.** (1) El **push** de los commits de la 📦1159, la 📦1160 y la 📦1161 (los de la 📦1156 a la 📦1158 ya están en `origin/Dev-Port`; la 📦1159 y la 📦1160 también, desde el 04-dic). (2) **El plan del cliente es `.xls` y el escritor es `.xlsx`**: decidir si la app trabaja sobre una copia `.xlsx` o si el archivo del cliente se convierte (una ronda propia, con la decisión del owner). (3) **Contratación (📦1163)** con desplegables propios y calendario propio. (4) Decidir si **3.1.6 (remisiones)** se arregla en su propia ronda: hoy su guard mira solo "No. Identificación" y "Fecha de Atención", y arreglar solo la fecha haría pasar el guard y generaría documentos con `NINGUNO`.

## 📋 Salud — el submódulo 3.1.3 abre directo en la Matriz de Exámenes (📦1162)

**La portada "Inicio" ya no está (📦1162).** Era una pantalla que no concluía: un hero, una franja de 6 KPIs y 6 tarjetas que repetían una por una las 6 pestañas de la barra de arriba. El owner la quitó. Ahora el submódulo **abre directo en la Matriz de Exámenes** y quedan las 6 pestañas que sí llevan datos.

**Los números que se usan siguen a la vista (📦1162).** Cargos, tipos de examen y vacunas ya vivían en los badges de sus pestañas: `loadKpis()` ahora solo los llena. Los tres que solo existían en la portada (grupos ocupacionales, exámenes de ingreso, vacunaciones requeridas) se anotaron en el historial y se quitaron: no estaban en ninguna otra parte de la app.

**El estado.** Test propio nuevo `main/test-profesiograma-sin-inicio-1162.js`: **28/28 checks + 17 mordidas**; los otros tests del módulo **40/40** y **20/20** (los dos estaban escritos contra la portada y se actualizaron sin bajar la cobertura); barrido CJK/EOL **0**; revisión visual real del visor: abre en la Matriz, 6 pestañas, sin hero ni KPIs ni tarjetas, y el explorer sigue entrando por su pestaña. Batería global: **205 tests, 201 verdes** (los mismos 4 "con fallos" de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).

**Lo que sigue pendiente.** (1) El **push** de los commits de la 📦1159, la 📦1160, la 📦1161 y la 📦1162 (los de la 📦1156 a la 📦1158 y los de la 📦1159 y la 📦1160 ya están en `origin/Dev-Port`). (2) **El plan del cliente es `.xls` y el escritor es `.xlsx`**: decidir si la app trabaja sobre una copia `.xlsx` o si el archivo del cliente se convierte (una ronda propia, con la decisión del owner). (3) **Contratación (📦1163)** con desplegables propios y calendario propio. (4) Decidir si **3.1.6 (remisiones)** se arregla en su propia ronda: hoy su guard mira solo "No. Identificación" y "Fecha de Atención", y arreglar solo la fecha haría pasar el guard y generaría documentos con `NINGUNO`.

## 📋 Gestión Integral — el modal "Nuevo Asociado" del 2.10.1 vuelve a su lugar (📦1163)

**El modal ya no se dibuja fuera de la ventana (📦1163).** El 2.10.1 mudaba sus capas (overlay y avisos) al `<body>` y les ponía `evs-scope` a sí mismas: como el CSS del módulo es scopeado por descendiente (`.evs-scope .evs-overlay`), el overlay dejaba de aplicársela su propia regla y perdía `position:fixed`, el fondo oscuro y el centrado — el modal salía abajo a la izquierda, tapando el pie. Las capas ahora se quedan dentro de `.evs-scope`: el scope tiene que ser un ancestro, nunca el mismo elemento.

**El modal ya se puede cerrar (📦1163).** `closeOverlay()` normaliza el prefijo `evs-` (los botones usan `data-close="modal-asoc"`), así que "Cancelar" cierra de verdad; antes `getElementById` devolvía `null` y el clic moría con un `TypeError`. El cierre que se hace después de guardar tenía el mismo fallo.

**El formulario nuevo abre limpio (📦1163).** Los errores ("El nombre es obligatorio") ya no salen al abrir: se revelan cuando el usuario pulsa Guardar, que marca los campos y avisa qué falta. El botón Guardar no se apaga: un botón apagado sin explicación no dice nada.

**El estado.** Test propio nuevo `main/test-evaluacion-seleccion-modal-1163.js`: **19/19 checks + 11 mordidas** (dos ejecutan el código real en un `vm`); los otros tests del módulo **66/66** y **22/22 mordidas**; barrido CJK/EOL **0**; revisión visual con el código real: modal centrado, fondo oscuro y "Cancelar" cerrando sin errores. Batería global: **206 tests, 202 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).

**Lo que sigue pendiente.** (1) El **push** de los commits de la 📦1159, la 📦1160, la 📦1161, la 📦1162 y la 📦1163 (los de la 📦1156 a la 📦1158 y los de la 📦1159 y la 📦1160 ya están en `origin/Dev-Port`). (2) **El plan del cliente es `.xls` y el escritor es `.xlsx`**: decidir si la app trabaja sobre una copia `.xlsx` o si el archivo del cliente se convierte (una ronda propia, con la decisión del owner). (3) **Contratación (📦1164)** con desplegables propios y calendario propio. (4) Decidir si **3.1.6 (remisiones)** se arregla en su propia ronda: hoy su guard mira solo "No. Identificación" y "Fecha de Atención", y arreglar solo la fecha haría pasar el guard y generaría documentos con `NINGUNO`. (5) El **prototipo** del 2.10.1 (`previews/…`, no versionado) quedó atrás: si se vuelve a correr el lab `_armar-evs.js`, hay que reaplicar el arreglo de las capas y del `closeOverlay`.

## 📋 Salud — el 3.1.6 (Nueva Remisión) ya lee el PDF de concepto médico ocupacional (📦1164)

**El PDF sí se leía; el extractor no (📦1164).** El error "Los datos extraídos no son válidos. Verifique el PDF." no significaba que el PDF estuviera dañado: el lector devolvía sus 2 432 caracteres sin problema. El formato de Comfamiliar Atlántico viene en una **tabla de dos columnas**, así que el rótulo y el valor caen en renglones distintos ("FECHA DE ATENCIÓN" en uno, "24/11/2026" dos más abajo), y los extractores buscaban "rótulo: valor" pegados: la fecha salía vacía y el guard **tumbaba el PDF entero**.

**Quinto formato y un extractor que tolera el rótulo separado (📦1164).** `formato_concepto_ocupacional` ("CONCEPTO MÉDICO OCUPACIONAL" con "ORDEN Nº"), detectado antes que los otros dos porque ese PDF también trae "PACIENTE:" y "DOCUMENTO: CC". Tres helpers nuevos (`_valorTrasRotulo`, `_fechaTrasRotulo`, `_bloqueEntre`), la fecha con **ventana acotada** (que se corta en "FECHA DE NAC" para no confundirla con la de nacimiento), el tipo de evaluación leído de la **casilla marcada** (y vacío si hay cero o más de una), y el **genérico** corregido también: rótulo con tilde ("Concepto Médico"), `$` como fin de **renglón** (flag `m`), estado civil que no se come el renglón y afiliación que ya no confunde "Empresa usuaria" con el empleador.

**El error ahora dice qué falta (📦1164).** "…no son válidos: falta Fecha de Atención. Verifique el PDF." El método `camposCriticosFaltantes()` es el que sabe la lista de campos críticos, y el mensaje la usa: un error que no dice qué falta no deja hacer nada.

**El estado.** Test propio nuevo `main/test-remisiones-extractor-1164.js`: **33/33 checks + 8 mordidas** (el código real del extractor en una caja de arena, corrido contra el texto real del PDF que falló); el test del módulo **77/77**; barrido CJK/EOL **0** (`utils/remisionUtils.js` sigue en CRLF); el PDF real del owner por el extractor real: **20 campos** y la validación crítica **verde**. Batería global: **207 tests, 203 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).

**Lo que sigue pendiente.** (1) El **push** de los commits de la 📦1159, la 📦1160, la 📦1161, la 📦1162, la 📦1163 y la 📦1164 (los de la 📦1156 a la 📦1158 y los de la 📦1159 y la 📦1160 ya están en `origin/Dev-Port`). (2) El **plan del cliente es `.xls` y el escritor es `.xlsx`**: decidir si la app trabaja sobre una copia `.xlsx` o si el archivo del cliente se convierte (una ronda propia, con la decisión del owner). (3) **Contratación (📦1165)** con desplegables propios y calendario propio. (4) **3.1.6 (remisiones) ya no está en la cola**: se arregló en la 📦1164 (queda pendiente solo ver si hay PDF de otra IPS con otra casilla marcada para ampliar el lector de casillas). (5) El **prototipo** del 2.10.1 (`previews/…`, no versionado) quedó atrás: si se vuelve a correr el lab `_armar-evs.js`, hay que reaplicar el arreglo de las capas y del `closeOverlay`.

## 📋 Salud — la ficha del 3.1.6 (Nueva Remisión) ya se ve como el resto de la app (📦1165)

**Un volcado plano de veinte cajas (📦1165).** El owner miró el 3.1.6 (Nueva Remisión) y dijo que el aspecto visual es "muy antiguo, no está en ritmo con el estilo moderno de la app". Los datos del PDF salían como **veinte cajas** con el rótulo en MAYÚSCULAS y el valor debajo, y los textos largos (los exámenes y las recomendaciones) apretados en media columna, en negrita y en mayúsculas: ilegibles. El registro de actividad era una lista de cajas con borde de color, y el módulo arrastraba la paleta vieja (`#2456d6`, `#eef1f7`, `Segoe UI`): por eso se veía de otra app.

**La ficha del trabajador (📦1165).** La tarjeta de datos se reescribe como una ficha: portada oscura (el nombre como nombre propio, "CC · edad · sexo · estado civil", el estado del concepto como chip y la fecha de atención), **tres indicadores** (tipo de evaluación, cargo y empresa) y bloques con lo que el PDF dice ("Identificación", "Concepto médico", "Exámenes realizados", "Recomendaciones laborales" y "Otros datos del PDF"). Los textos largos son texto y no caja, las recomendaciones salen como viñetas y el registro de actividad pasó a línea de tiempo.

**Presentación ≠ dato (📦1165).** `humanizar()` solo cambia la **visualización**: lo que lleva números no se toca, las siglas (EPS, ARL, SVE, SG-SST) se respetan, la razón social se muestra como la escribió la empresa y el nombre propio se capitaliza. El valor guardado y el del informe Word no cambian. La paleta quedó alineada con la canónica de la app y la portada usa **tokens propios** (`--remenv-hero-bg`), porque en modo oscuro `--remenv-blue-ink` se aclara y dejaría el texto blanco ilegible.

**El dato que faltaba (📦1165).** La ficha mostraba el **resumen** del concepto (el chip "Sin restricciones") pero **no el texto literal** ("Sin restricciones para el cargo"): el dato se perdía en la pantalla. Ahora el bloque "Concepto médico" abre con la conclusión de la IPS destacada. De paso se definió `--remenv-line-soft`, que estaba **usado y nunca definido**: el separador de las filas no se dibujaba.

**El estado.** Test propio nuevo `main/test-remisiones-ficha-1165.js`: **30/30 checks + 9 mordidas** (el componente real montado en jsdom, con la hoja real y los datos reales del PDF del owner); el test del módulo **77/77**; barrido CJK/EOL **0**; revisión visual real en claro y en modo oscuro. Batería global: **208 tests, 204 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).

**Lo que sigue pendiente.** (1) El **push** de los commits de la 📦1159, la 📦1160, la 📦1161, la 📦1162, la 📦1163, la 📦1164 y la 📦1165 (los de la 📦1156 a la 📦1158 y los de la 📦1159 y la 📦1160 ya están en `origin/Dev-Port`). (2) El **plan del cliente es `.xls` y el escritor es `.xlsx`**: decidir si la app trabaja sobre una copia `.xlsx` o si el archivo del cliente se convierte (una ronda propia, con la decisión del owner). (3) **Contratación (📦1166)** con desplegables propios y calendario propio. (4) **3.1.6 (remisiones) ya no está en la cola**: el extractor se arregló en la 📦1164 y la pantalla en la 📦1165 (queda pendiente solo ver si hay PDF de otra IPS con otra casilla marcada para ampliar el lector de casillas). (5) El **prototipo** del 2.10.1 (`previews/…`, no versionado) quedó atrás: si se vuelve a correr el lab `_armar-evs.js`, hay que reaplicar el arreglo de las capas y del `closeOverlay`.

## 📋 Gestión Integral — el plan .xls del cliente se trabaja sobre una copia .xlsx verificada (📦1166)

**El problema (📦1166).** El plan del cliente es un `.xls` (BIFF8) y el que escribe es ExcelJS, que solo entiende `.xlsx`. La 📦1161 lo resolvió **rechazando** el archivo con un motivo entendible, pero convertir el archivo del cliente deformaría el documento oficial. Y el plan sí se leía bien (el lector es SheetJS, que entiende BIFF8): el usuario veía su plan en pantalla y sus cambios se perdían.

**La decisión (📦1166).** Trabajar sobre una **copia `.xlsx`** en la misma carpeta, con el `.xls` **intacto** como documento oficial, y **verificar** la copia antes de usarla.

**Lo que se midió (📦1166).** Con el `.xls` real del repo (285 696 B, 900 celdas con dato, 251 fórmulas, 21 merges): la conversión da **0 diferencias** de valor, de fórmula y de celdas, y tras el guardado con ExcelJS sigue igual. Lo único que no viaja es el **formato** (fuentes, rellenos y bordes): la versión de SheetJS que usa la app no escribe estilos.

**El código (📦1166).** `main.js`: `rutaCopiaXlsxPlan`, `celdasConDatoDePlan`, `verificarCopiaPlan`, `convertirPlanXlsACopia` y `elegirArchivoPlan`. El handler `update-plan-trabajo-excel` crea la copia, la verifica y guarda en ella; si la verificación falla no guarda nada y borra la copia. `plan-view.html`: al detectar los archivos gana el `.xlsx` y tras guardar la interfaz apunta a la copia. La reparación usa el hermano `.xls` (del mismo año) como plantilla.

**El estado.** Test propio nuevo `main/test-plan-xls-copia-1166.js`: **35/35 checks + 8 mordidas** (el `main.js` real en una caja de arena contra el `.xls` real: el `.xls` intacto byte a byte, la marca en la copia y no en el original, y la verificación en contra: detecta el valor y la fórmula perdidos y borra la copia mala); el test de la 📦1161 actualizado a la regla nueva: **25/25 + 11 mordidas**; los otros tests del plan: **23/23** y **31/31**; barrido CJK/EOL **0**. Batería global: **209 tests, 205 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).

**Lo que sigue pendiente.** (1) **El commit de la nota de cierre (`3ab952f4`) quedó LOCAL, sin push**: la 📦1166 (`37629e15`) sí quedó en `origin/Dev-Port` y en `origin/Dev`, medido con `git ls-remote`. (2) **Contratación (📦1169)** con desplegables propios y calendario propio. (3) **La copia `.xlsx` no conserva el formato del original**: si el cliente necesita el plan con su formato original para imprimirlo y firmarlo, hay que decidir si se convierte con el Excel instalado (COM) o si se imprime desde el `.xls`. (4) Decidir la **próxima versión/build** del release (la v0.1.254 quedó cerrada). (5) El **prototipo** del 2.10.1 (`previews/…`, no versionado) quedó atrás: si se vuelve a correr el lab `_armar-evs.js`, hay que reaplicar el arreglo de las capas y del `closeOverlay`. (6) **La columna Descripción de la pestaña "Descripción de Pruebas"** (el otro 0,8rem del módulo) quedó como estaba: el owner solo pidió la de la Matriz.

## 📋 Gestión de la Salud — la Matriz de Exámenes (3.1.3) compacta: las casillas I/P/R juntas y la columna Descripción más chica (📦1167)

**Lo que pidió el owner (7-dic-2026).** Medir el tamaño de la fuente de la columna **Descripción** y el espacio entre las casillas **I, P y R** de la Matriz de Exámenes, juntarlas y bajar un punto la fuente de la descripción.

**La medición.** La columna Descripción usaba `font-size:0.8rem` (12,8 px) en un estilo en línea del JS; la tabla usa 0,85rem (13,6 px). El aire entre las casillas I/P/R era de **24 px** (12 + 12 del padding de la celda), **no** los 4 px del `gap` de `.ipr-group`: esa clase existe en la hoja pero la matriz **no la usa** (cada chip va en su propia `<td>`).

**El código (📦1167).** `perfiles-cargo-profesiograma-viewer.html`: la regla `.data-table td.ipr-td, .data-table th.ipr-th { padding-left: 2px; padding-right: 2px; }` y `margin: 0 auto` en `.ipr-cell`. `perfiles-cargo-profesiograma-viewer.js`: las `<td>` del chip llevan `class="ipr-td"`, las `<th>` de las letras llevan `class="ipr-th"`, la celda de Descripción baja a `font-size:0.75rem` y las de **GRUPO y CARGO** llevan `col-grupo`/`col-cargo` (0,8rem). Los títulos de los **tipos de examen** llevan `col-examen` (0,72rem = 11,52 px): son los más largos y se partían en dos renglones. Sellos: `PCP-20261207-v5-titulos-examen` en los tres sitios (el script del visor, el iframe del componente y el `index.html`); el sello se movió tres veces en la ronda porque el owner pidió ajustes sucesivos y él estaba mirando la app mientras tanto.

**El estado.** Test propio nuevo `main/test-matriz-ipr-compacta-1167.js`: **24/24 checks + 9 mordidas** (monta el CSS y el marcado reales en jsdom y mide: 4 px entre casillas, columna de 32 px, fuente de la descripción de 12 px, GRUPO y CARGO en 12,8 px, título de examen en 11,52 px entre las otras cabeceras (12,48 px) y sus letras I/P/R (10,4 px), letra y chip con el mismo padding, chip centrado y fila sin perder el alto); el test de la 📦1162 actualizado al sello nuevo: **28/28 + 17 mordidas**; el test del módulo: **40/40**. Batería global: **210 tests, 206 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos). Barrido CJK/EOL: **0**.

## 📋 Gestión de la Salud — el 3.1.3 se queda con dos secciones: la Matriz de Exámenes y Perfiles de Cargo (📦1168)

**Lo que pidió el owner (7-dic-2026).** "En Perfil del Cargo y Profesionograma solo deberíamos tener Matriz de Exámenes y Perfiles de Cargo; las secciones no agregan valor al submódulo. Quítalas sin afectar el código de lo que funciona."

**Lo que se quitó.** Cuatro secciones con su pestaña, su vista y todo su código: **Descripción de Pruebas**, **Recomendaciones**, **Vacunación** y **Trabajo en Alturas**. El submódulo pasó de 6 pestañas a **2**: Matriz de Exámenes y Perfiles de Cargo.

**La función que se mudó.** La tarjeta "Tipos de Examen (Columnas de la Matriz)" —la única forma de **editar o eliminar** un tipo de examen, o sea una columna de la matriz— vivía dentro de la pestaña que se quitaba. Se **mudó a la Matriz** (debajo de la matriz) y la Matriz ahora carga los tipos al abrirse. El botón "+ Tipo de Examen" de la Matriz no se tocó.

**El código (📦1168).** `perfiles-cargo-profesiograma-viewer.html`: fuera las 4 pestañas y las 4 vistas (y los 2 badges que tenían). `perfiles-cargo-profesiograma-viewer.js`: fuera el estado, los loaders, los renderers, los formularios, los guardadores, el wiring y las acciones de esas 4 secciones; el mapa de etiquetas del breadcrumb y la carga perezosa quedan con 2 vistas. La Matriz además **dejó de cortar las columnas**: `const cols = tiposExamen || []` (antes `.slice(0, 12)`, que dejaba 8 tipos fuera de la Matriz — uno con 5 asignaciones de cargo-examen que el usuario no veía); ahora muestra **los mismos 20 tipos** que administra la tarjeta de abajo, y el título de examen lleva un tope de 150 px para que el nombre más largo (130 caracteres) no infle la columna. Sellos: `PCP-20261207-v9-encabezado-matriz` en los tres sitios (el script del visor, el iframe del componente y el `index.html`); en esta ronda el sello se movió cuatro veces (v6 solo-matriz, v7 tipos-alineados, v8 tipos-panel, v9 encabezado-matriz).

**Lo que NO se tocó.** El bridge (`main/profesiograma-bridge.js`) sigue con sus 10 tablas `kp_*` y sus 28 handlers: el Excel GI-FO-047 **sigue entrando y saliendo** igual (el import carga las 8 hojas y el export arma un `.xlsx` desde la base). La cabecera con sus 3 botones, el explorer, la paleta y el resto de la app.

**El estado.** Test propio nuevo `main/test-profesiograma-solo-matriz-1168.js`: **25/25 checks + 10 mordidas** (que queden 2 pestañas y que ninguna de las quitadas dejó pestaña, vista ni código; que la tarjeta de tipos quedó en la Matriz y que la Matriz la carga; que **la Matriz no corte las columnas** y que nada pueda dejar un tipo inactivo — o sea, que la lista y la Matriz vean el mismo conjunto; que el bridge conserva sus tablas y handlers; que la cabecera y el explorer siguen; que los 3 sellos sean el mismo y no retrocedan). Los tests que vigilaban las 6 pestañas y los 3 badges se actualizaron: el de la 📦1162 **30/30 + 17 mordidas**, el del módulo **42/42** y el de la 📦1167 **26/26 + 9 mordidas**. Batería global: **211 tests, 207 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos). Barrido CJK/EOL: **0**.

**Lo que casi no se ve: el `</div>` del contenedor padre.** Al borrar las cuatro vistas, el corte de HTML se llevó también el cierre de `<div class="app-main">`: el visor quedó con **43 `<div>` y 42 `</div>`** (en `HEAD` estaba **71/71**). El navegador no avisa. Lo detectó un conteo de `<div>`/`</div>` contra `HEAD`, y el arreglo fue devolver el cierre a su lugar (igual que en `HEAD`: `app-main` cierra antes del toast, con el toast y el explorer afuera).

**El sello deja de ser literal en los tests (trampa 28).** La ronda movió el sello (primero a `PCP-20261207-v6-solo-matriz` y, con el arreglo del conteo, a **`PCP-20261207-v7-tipos-alineados`**) y dejó en rojo el test de la 📦1167, que fijaba el token viejo como literal. Los **cuatro** tests del 3.1.3 ahora **derivan** el sello del visor: los 3 sitios deben llevar **el mismo**, no debe quedar ninguno viejo colgado, no debe retroceder al mínimo de su paquete y **ningún test puede fijarlo como literal** (así el cache-bust sube en cada ronda sin romper nada).

**El frontend del 3.1.3 (📦1168).** La tarjeta de Tipos de Examen pasó a ser un **panel inline que arranca CERRADO** (`<div class="pcp-inline-panel" id="tipos-examen-panel">`, `max-height: 0` + `opacity: 0`, y `.is-open` con `max-height: 1600px`): lo abre el botón `btn-toggle-tipos-examen` de la cabecera de la Matriz, que lleva el **contador** (`badge-tipos-examen`, 20). Se borró el botón duplicado de "nuevo tipo" (los dos llamaban a `showNewTipoExamenDialog()`) y la columna DESCRIPCIÓN de la lista solo se dibuja si algún tipo la tiene (`conDescripcion`). El **encabezado de la Matriz**: los títulos de los 20 tipos se pegan a sus letras I/P/R (`vertical-align: bottom`) y el nombre se recorta a 4 renglones (`-webkit-line-clamp: 4` sobre un `<span class="col-examen-nombre">`), con **el nombre completo en el `title`**. La cabecera de la tarjeta puede partirse en dos renglones (`flex-wrap: wrap` en `.data-card-header`) y las acciones quedan enteras, con el buscador cediendo espacio (`flex: 0 1 240px`, `min-width: 180px`).

**Las mediciones (con layout real, no a ojo).** En la maqueta con el CSS y el markup reales más la base real (7 cargos, 20 tipos): la fila del encabezado pasó de **165 px a 79 px** (el título de 130 caracteres la estiraba) y la cabecera mide 1 renglón a 1280/1000/900 px y 2 renglones (título arriba, acciones abajo) a 800/700 px, **sin que ningún botón se salga de la tarjeta** (que tiene `overflow: hidden` y los cortaba). La tabla sigue scrolleando sola: 2624 px de ancho real dentro de un contenedor de 1179 px (`overflow-x:auto`).

**El estado.** Test propio `main/test-profesiograma-solo-matriz-1168.js`: **33/33 checks + 15 mordidas** (las 4 secciones quitadas no dejaron ni pestaña, vista ni código; la tarjeta de tipos quedó en la Matriz y la Matriz la carga; la Matriz no corta las columnas; el bridge conserva sus 10 tablas y sus handlers; el panel arranca cerrado, lo abre un botón con contador; la columna DESCRIPCIÓN es condicional; el título de cada tipo lleva el nombre completo en el `title` y se recorta a 4 renglones; los títulos van pegados a sus I/P/R; la cabecera se puede partir en dos renglones; los 3 sellos son el mismo y no retroceden). Los otros tres tests del 3.1.3: el de la 📦1162 **30/30 + 17 mordidas**, el del módulo **42/42** y el de la 📦1167 **26/26 + 9 mordidas** (su helper de la cabecera del tipo ahora acepta el `<span>` del nombre recortado). Batería global: **211 tests, 207 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).  Barrido CJK/EOL: **0**.

## 📋 Gestión de la Salud — el 3.2.1 (FURAT) muestra sus 4 indicadores como cards v2 (📦1169)

**Lo que cambió.** La tira de KPI del 3.2.1 (📦658, `.kpi-strip`, 4 mini-KPI en una fila) fue reemplazada por **4 cards v2** (card dentro de card): `.furat-kpi-cards` (grid de 4 → 2 → 1) con 4 `<article class="furat-kair-kpi furat-kair-kpi--v2" data-kpi="total|anio|mes|carpetas">`, cada una con `__inner` (rótulo, `__top` = valor + `__chip`, `__sub`, `__spark`) y un `<button class="furat-kair-kpi__foot" data-kpi-foot="...">`. El CSS vive en `reportes-accidentes-view.css`, **solo con tokens `--furat-*`** (cero hex → el modo oscuro se invierte solo) y **el CSS de la tira vieja se borró en la misma ronda** (trampa 302).

**Los 4 números NO cambiaron.** Siguen viniendo de los stats del filesystem (`reportes-accidentes-logic.js`: `total`, `currentYear`, `currentMonth`, `folders`) y los ids de siempre (`statTotal`, `statCurrentYear`, `statCurrentMonth`, `statFolders`). Lo nuevo sale de la **metadata** (`furat_metadata`): el **chip** ("N con ficha", de `analytics.withMetadata`, de `byYear[año]` y del último punto de `monthlyTrend`) y la **curva** de 12 meses (`monthlyTrend`), que solo lleva la card del **año**. Sin dato, la curva es **la línea de puntos**, nunca un 0 inventado. Cada pie lleva a su dato: Total y Carpetas → la Biblioteca (`switchView('library')`); Accidentes del año → la distribución por año; Accidentes del mes → la tendencia.

**El alto de las cards es el de la REFERENCIA: la "Selección y Contratación" de Gestión Humana.** El owner lo pidió con su captura: la pantalla de Aseplus (pestaña Selección) usa las **cards compactas** del módulo (`shared/kpi-cards.css` + `shared/kpi-cards.js`: valor de 20 px, chip de 10 px, bajada de 10,5 px, curva **plana** de 12 px y pie de 11 px, sin `min-height`). El 3.2.1 **porta ese dialecto tal cual** y su curva pasó a la plana de la referencia (viewBox fijo 200×12): con `width:100%` + `height:auto` escala sola con el ancho, así que **no hace falta repintar** al redimensionar (se fue el listener de `resize`). Medido en el navegador, cada uno con su CSS real: **referencia 118,05 px a 1280 y 125,78 px a 1800**; **3.2.1: 117,30 px y 124,95 px** — la diferencia es de 0,8 px (la card del 3.2.1 es 12 px más angosta por su margen lateral).

**El sello `FURAT-20261207-v2-cards` va en 4 sitios**: el `<link>` del CSS y el `<script>` del visor (en el HTML del módulo), el `&v=` de la URL del iframe (`reportes-accidentes-logic.js`) y el `?v=` del `logic.js` (`index.html`).

**El estado.** Test propio nuevo `main/test-reportes-accidentes-cards-v2.js`: **39/39 checks + 28 mordidas** (la tira vieja no existe ni en el HTML ni en el CSS; las 4 cards están con su anatomía completa y sus ids; el CSS es card dentro de card, con los 5 tonos del chip, la curva que se estira sin deformarse con el **alto plano de la referencia** (viewBox fijo 200×12), **sin un solo hex** y alineado con el header; los valores salen de los stats de siempre y **el único fallback es el 0**; el chip declara su universo; la curva sin dato es la línea de puntos; el chip del mes se calcula **después** de la serie; los 4 sitios del sello son el mismo y no retrocede; y del alto de la referencia: que la card **no tenga `min-height`** (B8), que use **las proporciones de la compacta** (B9), que la curva use el **viewBox fijo** (C12) y que **no haya listener de `resize`** (C13, invertido)). El test del módulo `tests/reportes-accidentes/test-premium-v2.js`: **50/50** (el check de `.kpi-strip` **invertido** y los 4 del cache-bust **derivados**, no literales). Batería global: 212 tests, 208 verdes. Barrido CJK/EOL: **0**.

**Lo que NO se tocó.** El bridge (`main/furat-bridge.js`: `furat_metadata` y sus handlers), la lógica, la base, las 2 pestañas (Resumen/Biblioteca), los gráficos y el módulo de Análisis.

## 📋 Gestión de la Salud — el 3.2.1 (FURAT) ve sus 28 reportes y los lee del PDF (📦1170)

**El problema eran DOS bugs, no uno.** El owner miró el 3.2.1 (con capturas) y vio la **Biblioteca con 28 reportes** y el **Resumen en cero** (0/0/0/11). (1) El Resumen (`getDashboardData`) leía **un solo nivel** de carpetas, pero los FURAT viven a **dos** (`3.2.1/2018/Enero/Furat X.pdf`) → contaba **0**; la Biblioteca ya escaneaba recursivo desde el fix 📦692 → veía los 28. (2) El año y el mes se buscaban en el **nombre del archivo** con `(name || path)`, o sea que la ruta nunca se miraba — y los FURAT se llaman "Furat Jorge Cantillo.pdf" (sin fecha). La fecha estaba **en el disco**: la carpeta (`2018/Enero/`), y coincidía con la del PDF **28 de 28**.

**El Tramo 1: el escaneo recursivo y el período heredado.** `reportes-accidentes-logic.js` ahora recorre el árbol entero (máximo 5 niveles, el mismo criterio que la Biblioteca) y recoge **solo los PDF** (el FURAT es PDF; los `.xls` de caracterización no son reportes de accidente). El período **viaja con la carpeta**: `periodoDeCarpeta(nombre)` saca el año y el mes del **nombre de la carpeta** y `heredaPeriodo(padre, hijo)` hace que la carpeta del mes (Enero) herede el año de la del año (2018). `extractYearFromName` y `extractMonthFromName` ahora buscan en el nombre **y** en la ruta (`nombre + ' ' + ruta`). Si el reporte ya tiene metadata, manda la **fecha real del accidente** (`accident_date`): es la misma fuente que usan la curva y los "Últimos reportes", así los 4 números no se contradicen. **Medido contra el disco real** (Aseplus): `total` **28**, `currentYear` **1** (2026), `currentMonth` **0** (Diciembre 2026), `folders` **11**, distribución por año **2018:2 · 2019:4 · 2020:4 · 2021:1 · 2022:3 · 2023:4 · 2024:4 · 2025:5 · 2026:1**.

**El Tramo 2: el extractor (archivo nuevo `utils/furatExtractor.js`).** Lee el PDF del FURAT con el **shim que ya usa el main process** (`utils/pdfjs-shim.js`, sin dependencias nuevas) y devuelve la metadata **en el formato que la UI ya entiende**: el **mecanismo** es el **tipo** (golpe 10 · caída 6 · esfuerzo 5 · exposición 4 · otro 3) y la **lesión** es la **gravedad** (leve 14 · moderado 10 · grave 3 · mortal 1, con `mortal` si generó muerte). El orden de los grupos de gravedad es el que decidió el owner (leve → moderado → grave) y **gana el primer grupo que matchea**; está en **una sola constante** (`SEVERIDAD_GRUPOS`), así que cambiarlo es una línea. La clasificación oficial ("Propios del trabajo") **no** se guarda. **Leídos 28 de 28**: fecha 28/28 · tipo 28/28 · gravedad 28/28 · área 28/28 · descripción 28/28 · reportado por 13/28 (el PDF no lo trae en los otros 15).

**Lo que NO se guarda solo.** El handler `furat:extract-metadata` (en `main/furat-bridge.js`, el log pasó de `handlers=7` a `handlers=8`, con el shim **lazoso**), `furatExtractMetadata` en `preload.js` y la ruta `furat-extract-metadata` en la lógica. El botón nuevo **"Extraer datos"** (barra de la Biblioteca) arma la cola con los PDF sin ficha y abre el primero con el formulario **prellenado**; el modal tiene **"Guardar y siguiente"** (dice cuántos faltan) para encadenar los 28, y **cancelar corta la cadena**. El modal avisa de dónde salieron los datos. Hay además una **acción por fila** (lapicero) para editar la metadata sin click derecho. **La app no guarda nada por su cuenta**: el owner revisa y guarda.

**El badge de carpeta (corregido).** Decía **"2 reportes · Vacía"**: la card cuenta recursivo y el badge miraba solo los archivos directos. Ahora los dos cuentan el mismo conjunto (la carpeta y sus descendientes).

**El sello `FURAT-20261207-v4-extraccion` va en los 4 sitios**: el `<link>` del CSS y el `<script>` del visor (en el HTML del módulo), el `&v=` de la URL del iframe (`reportes-accidentes-logic.js`) y el `?v=` del `logic.js` (`index.html`).

**El estado.** Test propio nuevo `main/test-reportes-accidentes-extraccion.js`: **37/37 checks + 20 mordidas**. Los del **extractor** se ejecutan de verdad (el módulo se carga en un `vm` y se le llaman los mapeos); los de la **lógica son funcionales**: se corre la lógica **real** contra un árbol de carpetas de mentira (3 PDF en dos niveles, 2 `.xls`, un PDF suelto en la raíz y una metadata con `accident_date`) y se mira qué cuenta; los de la **vista** comprueban el botón, el modal prellenado, el orden (la metadata guardada manda sobre el extractor), la cadena, el corte al cancelar y la acción por fila. Test del módulo `tests/reportes-accidentes/test-premium-v2.js`: **50/50**. Batería global: **213 tests, 209 verdes** (los mismos 4 de siempre). Barrido CJK/EOL: **0**.

**Lo que NO se tocó.** La tabla `furat_metadata` (mismo esquema), la clasificación oficial del FURAT, los gráficos del módulo de Análisis (se llenan solos con la metadata), las 2 pestañas, la paleta, el modo oscuro y el resto de la app.

**El Análisis ahora se arma con DOS fuentes (📦1171).** `utils/furatAnalytics.js` (archivo nuevo): **cachea** la lectura de los PDF por (ruta + mtime + tamaño), **fusiona** con la ficha guardada (**la guardada manda**, por archivo) y **agrega** las 4 distribuciones. **No escribe nada en la base** (ni un `prepare(`): leer no es guardar, el owner sigue revisando y guardando desde el modal. `getFuratAnalytics` (en `main/furat-bridge.js`) quedó **async** y acepta el nombre de la empresa o el objeto `{companyName, filePaths}`; el shim de PDF se carga **dentro** de la función.

**El recorrido de los datos.** `getDashboardData` (la lógica) devuelve además `furatFiles` (los PDF que encontró); el visor lo guarda en `furatFilePaths` y lo manda con el pedido `furat-get-analytics`; el main lee del PDF los que no tienen ficha. El preload reenvía el payload tal cual (`furatGetAnalytics: (payload) => …`).

**Lo que sale (disco real de Aseplus, 28 FURAT).** Por tipo: golpe 10 · caída 6 · esfuerzo 5 · exposición 4 · otro 3. Por gravedad: leve 14 · moderado 10 · grave 3 · mortal 1. Top áreas: OTRAS AREAS COMUNES 10 · ALMACENES O DEPOSITOS 7 · AREAS DE PRODUCCION 4 · AREAS RECREATIVAS O DEPORTIVAS 3 (+ 4 áreas de 1); se **agrupan** por clave (sin tildes ni dobles espacios, sin distinguir mayúsculas) y se **muestran** como vinieron. Tendencia de 12 meses **calendario**: **1** en Ene 26 y 0 en los otros 11 (el FURAT más reciente es de enero de 2026). Primera lectura: **1.216 ms**; con cache: **76 ms**.

**Lo que se ve.** La pista del Análisis: **"Basado en 28 reportes · 28 leídos del PDF"** (o "· N con ficha guardada"). Los chips de las 4 cards pasaron de "N con ficha" a **"N con datos"**. Los estados vacíos ya no dicen "subí FURATs con metadata": ahora dicen "Ningún FURAT tiene fecha de accidente" / "…tipo de accidente legible" / "…una gravedad legible" / "…un área legible".

**El sello `FURAT-20261207-v5-analisis` va en los 4 sitios**: el `<link>` del CSS y el `<script>` del visor (en el HTML del módulo), el `&v=` de la URL del iframe (`reportes-accidentes-logic.js`) y el `?v=` del `logic.js` (`index.html`).

**El estado.** Test propio nuevo `main/test-reportes-accidentes-analisis.js`: **39/39 checks + 15 mordidas**. El módulo de análisis **se ejecuta** (vm + extractor de mentira + archivos reales para el mtime); el **puente también** (vm con `electron` de mentira → `registerFuratHandlers({})` → se invoca el handler de verdad); la lógica **se corre** contra un árbol de carpetas de mentira; el sello **se deriva** del HTML. Test de la 1170: 37/37 + 20 mordidas. Test de las cards de la 1169: 39/39 (se actualizó el check del rótulo del chip, no se borró). Test del módulo: 50/50. Batería global: 214 tests, 210 verdes (los mismos 4 de siempre).

**Lo que NO se tocó.** La tabla `furat_metadata` (mismo esquema y sin escrituras nuevas), la ficha guardada (sigue mandando y el modal sigue siendo la vía de revisión), la ventana de la tendencia (12 meses calendario), las 2 pestañas, la paleta y el modo oscuro.

---

## 📦1172 · Conciliación con la ARL (Colmena Seguros) — 3.2.1

**El módulo nuevo de la ronda** es la conciliación: el 3.2.1 guarda los FURAT (PDF) que la empresa radicó, y esta vista los cruza contra el **reporte de la ARL** para ver si existen de verdad allá. Tres listas, una por pregunta:

| Lista | Qué contesta |
|---|---|
| `sinRespaldo` | Tengo un FURAT y **la ARL no lo tiene registrado** |
| `sinPdf` | **La ARL tiene el caso** y en la carpeta no hay el PDF |
| `discrepancias` | El mismo caso en los dos lados con **datos distintos** |

**La llave de cruce es el número de radicado** (la primera línea del FURAT). Es lo único que se compara: la **fecha del accidente** (la misma magnitud en las dos fuentes). Todo lo demás se muestra, no se cruza.

**El contrato con el main.** El renderer no lee PDFs ni Excel: pide `furat:pick-colmena-excel` (el main abre el diálogo nativo y devuelve la ruta) y `furat:conciliar` (el main lee el Excel, lee el radicado de cada PDF y devuelve las tres listas). La respuesta del puente es `{ success, conc, excel }` — la clave se llama `conc` a propósito (trampa 349: una palabra que un corrector pueda "corregir" es un bug esperando).

**Lo que NO se toca.** La base de datos (mismo esquema, sin escrituras: la conciliación es una lectura), la ficha guardada, la ventana de la tendencia y las dos pestañas que ya existían.

**Lo que falta.** El **Excel real** exportado de la Oficina Virtual (para cerrar los encabezados) y el **conector** (📦1173): la app entra al portal con usuario y clave, con la credencial **cifrada por empresa** (`safeStorage`) y con **humano en el loop** (el login de Colmena tiene hCaptcha y TOTP: la app no puede pasar sola).

## 📦1174 · La prueba psicotécnica como insumo de la decisión "pasa / no pasa" — Selección

**Lo que cambió.** El informe de la prueba psicotécnica pasó a ser un **dato registrado** en la vista de Selección, y el veredicto quedó **decidido por una persona** con su motivo obligatorio. Si no pasa, el proceso **se cierra** con el estado terminal "No continúa".

**El dato de fondo.** El informe del proveedor (Ancla de Carrera + DISC) **no trae veredicto**: no hay puntaje global, ni escala de corte, ni "recomendado / no recomendado" — el propio documento dice que *"ninguna dimensión o patrón en DISC es mejor o peor que otras"*. Por eso la app **no calcula** el "pasa / no pasa": lo muestra y lo guarda.

| Lo que trae el informe | Cómo se registra |
|---|---|
| Las **8 anclas** con puntaje y nivel | `anclas` (las 3 que la persona confirma) + `anclasInforme` (las 8, como evidencia) |
| Los **3 perfiles del DISC** (personal / laboral / combinado) de las 4 dimensiones | `disc` + `perfil` (cuál se mira) |
| Dimensiones dominantes, patrón clásico, experiencia y fase | `dominantes`, `patron`, `experiencia`, `fase` |
| El nombre del evaluado | `nombreInforme` — si **no** es el del aspirante, la vista avisa |

**El contrato con el main.** El renderer no lee el PDF: manda los **bytes** por IPC (`leerPruebaPsicoPdf`) y el main los extrae con el shim de PDF del repo. **La respuesta del canal es una ENVOLTURA** (`{datos, avisos}`): el formulario se llena con `datos`, no con `data` — leer la envoltura como si fueran los datos deja el formulario vacío y se pierde la evidencia del informe (las 8 anclas, la experiencia, la fase y el nombre del evaluado). El veredicto se guarda con `guardarPruebaPsico` (que exige `veredicto` y `motivo`), y el cierre del proceso va con `marcarNoContinua` / `reabrirProceso`. El extractor se carga **lazy** (pdfjs-dist pesa).

**El "No continúa".** Estado terminal **distinto de "dar de baja"** (que es limpieza de datos): motivo + fecha + autor, sale del tablero y de los KPIs, **bloquea** el avance / el próximo contacto / la observación, **no borra nada** y se puede **reabrir**.

**Lo que no se toca.** El export CSV (sus 11 cabeceras son las literales de la hoja del cliente), el import CSV, el módulo de Contratación, la paleta y el modo oscuro. Y **no se lee ningún PDF al abrir el módulo**: el lector corre solo cuando el owner suelta el archivo en el dropzone.

**Verificación.** Test propio **68/68 + 14 mordidas** (el puente se ejecuta con una base de mentira y el código mutado se evalúa en un `vm`; el extractor se corre contra un texto con la forma del informe real; y la vista se prueba **montada** con el PDF **arrastrado** de verdad). Los otros del módulo: **41/41 · 30/30 · 331/331**. El extractor se verificó contra el **PDF real** del owner.

## 📦1175 · Los parámetros de aceptación: la app propone el veredicto — Selección

**Lo que cambió.** El "pasa / no pasa" de la prueba psicotécnica ya no depende solo de la mirada de quien revisa. La empresa escribe sus **criterios de aceptación**, la app los **compara contra el informe** y **propone** un veredicto con su motivo; la persona confirma o cambia.

| Lo que se escribe | Con qué se compara |
|---|---|
| El **mínimo y el máximo** de cada dimensión del DISC (D, I, S, C) | El nivel del informe en el perfil elegido (personal / laboral / combinado) |
| El **nivel mínimo** de hasta 3 anclas | El nivel de esa ancla en el informe |
| Las **dominantes exigidas** y las **excluidas** | Las dimensiones dominantes del informe |
| El **patrón clásico** esperado | El patrón del informe |

**Las tres reglas del motor.** (1) Los criterios se escriben con los **niveles del informe** (Bajo · Medio · Alto · Muy alto), no con números: el que los escribe piensa en niveles y el informe los trae en niveles. (2) **Un dato que el informe no trae no es un incumplimiento** (queda `ok: null`): no se puede incumplir lo que no se midió. (3) Un perfil **sin criterios no evalúa** y el veredicto es de la persona.

**El contrato con el main.** Los parámetros son **globales por empresa** (no por cargo) y **versionados**: `guardarPerfilAceptacion` crea una versión nueva y deja la anterior como histórico (una sola vigente), así que la decisión de un proceso conserva el perfil con el que se tomó. El canal del PDF trae la **evaluación**; el veredicto y su motivo los sigue poniendo una persona. El **origen** del veredicto (`perfil` / `manual`) lo deduce el puente comparando la evaluación contra lo que se guarda.

**El cierre es otra decisión.** Guardar un veredicto **ya no cierra el proceso** (en la 📦1174 un "NO PASA" lo cerraba solo). El proceso se cierra a mano, con su motivo, y se puede reabrir. El motivo de la prueba y el motivo del cierre son dos cosas distintas.

**El aviso va al lado del veredicto.** El texto "no hay parámetros de aceptación" estaba **arriba** del formulario del modal de la prueba y con el modal scrolleado (el veredicto está al final) **nadie llegaba**: la app parecía no proponer nada y no decía por qué. Ahora el aviso **acompaña al veredicto** y trae el botón **"Escribir los parámetros"**. Solo se pinta cuando **ya se leyó el informe** (antes no se sabe si el perfil va a evaluarlo) y se esconde cuando **hay veredicto propuesto**.

**La ayuda de cada criterio.** Cada campo del modal de parámetros tiene un **?** que despliega, justo debajo, qué mide ese criterio, qué espera y qué pasa si el dato no viene ("queda SIN DATO: no cuenta como incumplimiento"). Es **emergente** (se abre y se cierra en el sitio), no una sección permanente: el modal es largo y el que diligencia necesita la explicación en el momento de elegir. Los ocho campos del DISC comparten un panel ancho debajo de la grilla.

**Lo que no se toca.** El export CSV (sus 11 cabeceras son las literales de la hoja del cliente), el import CSV, el módulo de Contratación, la paleta y el modo oscuro. Los parámetros no crean criterios por cargo.

**Verificación.** Test propio **64/64 + 15 mordidas** (el motor se ejecuta con los datos reales del informe; el puente se ejecuta con una base de mentira y el código mutado se evalúa en un `vm`; la vista se monta **dos veces**: con perfil (el aviso queda oculto porque hay veredicto propuesto) y **sin perfil** (el aviso se pinta al lado del veredicto, con su botón, que abre el modal de los parámetros); el modal de los parámetros se comprueba **montado** (los 14 "?" con su texto, que al pulsarlo despliega la explicación y al volver a pulsarlo la cierra; que no queden ids repetidos ni campos sueltos); y se comprueba que el canal del informe lleva la empresa y que el botón del veredicto muestra la elección). Los otros del módulo: **41/41 · 30/30 · 331/331**.

## 📦1175h · El veredicto lo calcula la app — y si no puede, lo dice — Selección

**Lo que cambió.** El cálculo del veredicto **ya funcionaba** (contra la base real y el informe real: cumple 4 de 4 criterios). Lo que fallaba era el **mensaje**: la app decía "No hay parámetros de aceptación cargados" cuando **sí los había**, porque el informe había llegado sin la empresa y porque el mensaje era uno solo para todos los casos.

**El contrato nuevo.** El canal del informe devuelve además **`empresaResuelta`** (si pudo identificar la empresa) y **deja la excepción en el log** en vez de tragársela. La vista tiene **cuatro textos** y elige el que corresponde: (1) no se pudo identificar la empresa activa (cerrá y abrí la app); (2) hay parámetros guardados pero el informe no se pudo evaluar; (3) todavía no hay parámetros para esta empresa (con el botón para escribirlos); (4) todavía no pudo calcularlo.

**La regla que queda.** Un mensaje de la app no puede mentir: "no hay X" solo se dice cuando se comprobó que no hay X; cuando hay X y falta otra cosa, el mensaje dice QUÉ faltó.

**Verificación.** Test propio **72/72 + 17 mordidas** (17 muerden). Los otros del módulo: **68/68 · 41/41 · 30/30 · 331/331 · 171 OK**. Sello: `GH-20261209-psico1175h`.
## 📦1176 · El Panel de Control no se cae cuando la carpeta de la empresa no está

**Lo que cambió.** El Panel de Control se caía ENTERO cuando la carpeta de la empresa no se podía leer (el Drive desconectado, la carpeta movida): mostraba un `ENOENT` crudo con la ruta y **nada** del panel, ni los KPIs que sí estaban en la base. Ahora:

- la carpeta que falta **no tumba nada**: se avisa y el panel sigue con lo que sí pudo leer;
- el error crudo **nunca sale en pantalla**: sale una frase que dice qué falta, y la **traza queda en el log**;
- el aviso se dice **chiquito**, en el subtítulo de la tarjeta de tareas (después de `updateFilterUI`, que pisa ese subtítulo).

**La regla que queda.** Lo que no se puede leer **se avisa, no se propaga**: una pantalla que tiene datos de varias fuentes no puede morir por la fuente que falta. Y un ENOENT con la ruta del cliente no es un bug del código: es el disco de la empresa que no está.

**Verificación.** Test propio **17/17 + 5 mordidas** (el handler del panel se ejecuta en un `vm` con el disco de mentira: sin carpeta responde bien y avisa; con ENOENT no sale el error crudo).

## 📦1177 · La vista de Selección: una sola persona, una sola verdad

**Lo que cambió.** (1) **El expediente es de una persona**: al abrir un aspirante se ve ese, no la lista de los demás (la lista vive en la tabla). (2) **El informe de la prueba psicotécnica ES la etapa "pruebas"**: el puente la deriva al leer la fila y la guarda al escribirla → los puntos de avance, el tablero y el expediente cuentan lo mismo. (3) **APTO lleva la decisión** (contratado · puntaje · el veredicto de la prueba mientras no se decide) y **ESTADO dice "Sin próximo contacto"** cuando no hay fecha (y se puede programar desde la tabla). El veredicto ya no cuelga del nombre. (4) **El aire sale de una escala**: 4 · 8 · 12 · 16 · 24 · 32.

**La regla que queda.** Un dato se cuenta en la columna que le toca, y un guion no dice qué falta: la app dice qué falta y, si se puede, deja hacerlo.

**Verificación.** Test propio **18/18 + 8 mordidas** (8 muerden). Los checks que codificaban lo viejo se invirtieron (1174 y seguimiento). Sello: `GH-20261209-sel1177`.

## 📦1178 · El home de empresas: los estados dicen lo que hacen

**Lo que cambió.** (1) **La empresa inactiva no es una puerta**: se ve, dice "Inactiva", lleva `aria-disabled` y un título que explica por qué — y el clic avisa y **no** entra (antes entraba igual que a una activa). (2) **La región viva solo dice lo que pasó**: "Empresa seleccionada" aparece al elegir, no al enfocar. (3) **Cada hover mueve lo que significa lo que dice**: la flecha del chip acompaña a la tarjeta, la del CTA avanza y el atajo ↵ se enciende; la inactiva no se mueve ni se tiñe; "Ver todas" se tiñe y tiene anillo de foco. (4) El rótulo de la grilla es un `h3` y el control "Ver todas" declara `aria-expanded`.

**La regla que queda.** Un estado que se ve tiene que cambiar la conducta, y un mensaje de la app solo dice lo que pasó.

**Verificación.** Test propio **21/21 + 9 mordidas** (9 muerden). El del 1149 sigue en **115/115**. Sellos: `20261210-empresas-d2`.

**El sello cruza rondas.** Al subir el `?v=` del premium hubo que re-apuntar **dos** tests, no uno: el de la ronda del sello (el del 📦1149) y el del 📦893, que también lo nombra y quedó pidiendo el viejo. El test viejo no se borra: se re-apunta, y el sello anterior queda como check invertido.

**La unidad `G:` volvió** (el owner conectó el Drive): los dos tests de carpeta ya corren (37/37 y 26/26).

**Batería global.** 220 tests, 216 en verde: los 4 rojos son de antes (el cache-bust de los anexos y el artefacto del runner con los "cards-v2"). Los dos ERROR por la unidad `G:` desaparecieron.

## 📦1179 · El cambio de un mes se pinta en el sitio

**Lo que cambió.** (1) **La grilla de meses se PINTA, no se rehace**: los 12 botones se crean una vez y el clic les cambia la clase y la letra, así que el `transition` del CSS puede animar el cambio de color (antes el botón se destruía y volvía a nacer: el color saltaba). (2) **El anillo del mes mirado es una clase** (`.kair-mesbtn.is-visto`), no un estilo en línea. (3) **El clic repinta solo su celda del Gantt**. (4) **El dashboard (oculto mientras se está en Cronograma) no se refresca en el clic**: queda pendiente y se actualiza al volver a esa pestaña. (5) **Si el Excel vuelve igual, no se reconstruye nada**: el post-guardado re-leía el archivo y rehacía toda la pantalla (el botón verde moría y volvía a nacer: eso era el parpadeo).

**La regla que queda.** Lo que cambia se pinta en el sitio; lo que no cambió no se rehace; y lo que está oculto no se refresca hasta que se va a ver.

**Verificación.** Test propio **28/28 + 8 mordidas** (8 muerden). Sellos: `PLAN-20261210-v6-mes-fluido` (el iframe) y `PLAN-20261210-v5-mes-fluido` (el archivo de lógica).

**Batería global.** 221 tests, 217 en verde: los 4 rojos son de antes (el cache-bust de los anexos y el artefacto del runner con los "cards-v2"). Cero regresiones.

## 📦1180 · El colapzable colapsa de verdad

**Lo que cambió.** (1) **Las filas de una carpeta se crean SIEMPRE** y llevan el dato de a qué carpeta pertenecen (`data-carpeta-hijo`); una carpeta cerrada las tiene ocultas (`is-hidden` + `display:none`). (2) **El chevron las muestra y las oculta EN EL SITIO**: la tabla no se rehace y el scroll no se pierde. (3) **El auto-scroll ignora la fila oculta**: la guarda que antes protegía el scroll ("si no hay fila, no hay nada a lo que seguir") ahora dice "si la fila está oculta, tampoco", porque una fila con `display:none` tiene rect 0 y el scroll saltaría al principio de la tabla. (4) **El control declara su estado** (`aria-expanded`).

**La regla que queda.** Un control que cambia un estado tiene que cambiar la pantalla, no solo su propio icono; y cuando el modelo de una parte cambia, la guarda que lo protegía se mueve con él.

**Verificación.** Test propio **26/26 + 7 mordidas** (7 muerden; incluye el caso de DOS carpetas: cada chevron colapsa solo la suya). Sellos: `PLAN-20261210-v7-colapsable` (el iframe) y `PLAN-20261210-v6-colapsable` (el archivo de lógica).

**Batería global.** 222 tests, 218 en verde: los 4 rojos son de antes (el cache-bust de los anexos y el artefacto del runner con los "cards-v2"). Cero regresiones.

## 📦1181 · Los tres estados del mes y el texto que no se esconde

**Lo que cambió.** (1) **El clic normal recorre los TRES estados en orden**: `sin estado → C → P → sin estado`. El estado en blanco es un estado de primera clase y **se ve** (la letra "-" del mes sin estado); el owner lo pidió así ("si la quiero dejar en blanco no puedo": un estado que no se puede alcanzar es un estado que no existe), así que no hay atajos: el Mayús+clic se quitó y hace lo mismo que el clic. (2) **El texto del botón NO cambia de color entre estados**: es siempre el mismo azul-oscuro (`--kair-text`), porque un texto que acompaña al color de su fondo pasa por tonos que no contrastan con el fondo intermedio — medido, el contraste caía a **1,01:1 (invisible)** al pasar de blanco a verde. Con un solo color el recorrido entero queda legible: **15,97:1** sobre blanco, **6,28:1** sobre verde y **7,30:1** sobre ámbar (y **6,04:1** en el peor frame del ciclo completo, verde → ámbar). (3) **El chip del Gantt se ve igual que el botón** y también se anima. (4) El `title` del botón y una pista bajo la grilla le explican el ciclo al owner.

**La regla que queda.** Los estados que se usan son estados de primera clase (un clic normal los recorre y el vacío se VE), y un texto que acompaña al color de su fondo **no puede fundirse**: se queda en un solo color que contraste con todos los fondos del recorrido — y el contraste se **mide**, no se supone (el test simula el fade frame por frame y exige 4,5:1).

**Verificación.** Test propio **25/25 + 10 mordidas** (10 muerden; 0 vacías), con el contraste medido en los seis recorridos del ciclo (peor frame: 6,04:1). Sellos: `PLAN-20261210-v10-texto` (el iframe) y `PLAN-20261210-v9-texto` (el archivo de lógica).

**Batería global.** 223 tests, 219 en verde: los 4 rojos son de antes (el cache-bust de los anexos y el artefacto del runner con los "cards-v2", que corridos sueltos dan 17/17, 14/14 y 17/17 con exit 0). Los 4 que no dan resumen terminan sueltos en exit 0. Cero regresiones.

**El commit y el push.** Las dos rondas quedaron en `58c28bfb` (`📦1180-1181`, 11 archivos). `origin/Dev` quedó en `58c28bfb` (fast-forward desde `0871771f`); `origin/Dev-Port` sigue en `34b11f29` (el owner pidió commit sin push).

## 📦1182 · El Plan de Trabajo cuenta una sola historia

**Lo que cambió.** (1) **La marca del Excel ya no se descarta**: la `c` minúscula, la `p` minúscula y la marca con espacios se leen (el módulo mostraba 273/237/36/10 y 87% cuando el archivo dice **278/238/40/13 y 86%**). (2) **El Inicio y el Panel de Control cuentan celdas**, como el módulo (antes contaban actividades: 53% contra 86%). (3) **"Actividades por Estado" cuenta actividades** y suma el total (23 sin programar + 26 pendientes + 56 cumplidas = 105), y cada barra dice en su tooltip qué cuenta. (4) Las leyendas ámbar dicen **"Pendientes"** (lo que grafican) y **"Vencidas" se dice como subconjunto** ("De las 40 pendientes · meses ya cerrados"). (5) Los **cinco ejes** se calculan con el dato: ninguno se queda corto ni desperdicia el alto. (6) El aviso de vencidas ya no lleva un 87 escrito a mano.

**La regla que queda.** Un dato se cuenta en una unidad y la unidad se dice en todas partes; y lo que no es una actividad no se cuenta ni se destruye.

**Verificación.** Test propio **52/52 + 16 mordidas** (16 muerden; 0 vacías): `main/test-plan-coherencia-1182.js`. La pantalla se **monta en jsdom** (de ahí se leen los ejes y los tooltips del DOM) y el cálculo del home se corre contra un **Excel sintético**, no contra el archivo del cliente. Los **cinco** tests del repo que codificaban lo viejo se re-apuntaron (no se borraron): `test-plan-kpi-cards-v2` (120/120 + 23 mordidas), `test-grafico-se-ve-bien` (43/43), `test-radar-gi-829` (24/24), `test-panel-cards-v2` (48/48 + 9 mordidas) y `test-gestion-integral-cards-v2` (38/38 + 14 mordidas). Sellos: `PLAN-20261210-v12-coherencia` (el iframe) y `PLAN-20261210-v11-coherencia` (el archivo de lógica).

**Batería global.** 224 tests, 220 en verde: los 4 rojos son los de antes (el cache-bust de los anexos, que es real y de otra ronda, y el artefacto del runner con los "cards-v2", que corridos sueltos dan 38/38, 55/55 y 52/52 con exit 0). La línea base se midió contra `HEAD` (`git archive HEAD` a una carpeta aparte): **cero regresiones**.

**Lo que queda para el owner.** La "P" de la fila de encabezado "Contratistas y Proveedores" (mayo) no se cuenta porque no es una actividad, y el guardado no la toca: si quiere el archivo del cliente limpio, es una decisión aparte.

**El commit.** `86bd0bff` (`📦1182`, 11 archivos, +944 / −121) en `Dev-Port`. Sin push (el owner autorizó commit, no push) y sin bumpear la versión.

## 📦1183-1184 · El Informe Gerencial del Plan de Trabajo

**Lo que pidió el owner.** (16:17) "necesito que trabajes en la interfaz para la sección de informe gerencial", con la captura de la tarjeta "Informe Gerencial" del portal del Plan de Trabajo. (17:19), viendo la sección 5 ya montada: "en lugar de los puntos criticos la app debe poder mostrarme las actividades pendientes del cronograma que no se han realizado".

**Lo que cambió.** (1) **El Informe Gerencial dejó de ser un `alert`**: la tarjeta del portal abre una TERCERA pestaña de la vista del Plan de Trabajo (`?vista=informe`), y esa pestaña es un documento (hoja angosta y centrada, no otra pantalla de control) con seis secciones: resumen ejecutivo, indicadores, comportamiento mes a mes, cumplimiento por línea, pendientes y conclusión. (2) **El PDF es real**: lo arma el proceso principal con `pdf-lib` (`main/plan-informe-pdf.js`, módulo puro sin Electron y sin disco) a partir del resumen YA calculado por la vista, y el botón "Descargar PDF" pregunta dónde guardarlo. (3) **La sección 5 pasó de "Puntos críticos" a "Actividades pendientes"**: lista TODAS las actividades con celdas pendientes (no solo las de meses ya cerrados), con las urgentes primero, la marca "MES YA CERRADO" en rojo y borde ámbar para las que están en plazo, y una línea de encabezado con la cuenta real ("N actividades pendientes · M celdas por ejecutar"). (4) **El PDF pagina**: con el plan real del cliente el contenido no cabía en una hoja y las últimas filas se perdían; ahora abre hoja, repite la cabecera de la tabla y pone "Página X de Y".

**Los tres defectos que aparecieron y quedaron corregidos.** (a) **La pestaña no hacía nada al tocarla**: un comentario se había comido la línea del `addEventListener` (se abría por URL, pero el clic no respondía). (b) **El PDF cortaba el dato** y **el nombre largo de una línea se encima con las columnas de números**. (c) **El documento decía "las 1 celdas"**: ahora el singular y el plural se eligen con el número.

**La regla que queda.** Una tarjeta que promete un archivo lo produce (y el que arma el archivo no calcula el dato: dibuja lo que le mandan); un documento para imprimir pagina, porque un informe que corta el dato miente; y el listado de un informe es el que el owner pidió ver (TODAS las pendientes), no el subconjunto que a uno le parece más urgente.

**Verificación.** Test propio **36/36 checks + 6 mordidas** (6 muerden; 0 vacías): `main/test-plan-informe-1183.js`. La pantalla se **monta en jsdom** (la pestaña se abre con un **clic**, no solo por URL), el PDF se **arma con el código bajo prueba, se LEE con pdf.js y se compara** con los números del fixture, y se prueba que un plan largo **pagina** en vez de cortarse. La mordida nueva ("la lista vuelve a mostrar solo las de mes ya cerrado") cae con 5 checks rojos. Sellos: `PLAN-20261210-v15-informe` (el iframe) y `PLAN-20261210-v13-informe` (el archivo de lógica).

**Batería global.** 225 tests, 221 en verde: los 4 rojos son de antes (el cache-bust de los anexos, que es real y de otra ronda, y el artefacto del runner con los tres "cards-v2", que corridos sueltos dan 38/38, 55/55 y 52/52 con exit 0). La línea base se midió contra `HEAD`: **cero regresiones**.

**Lo que queda para el owner.** (1) **Mirarlo en la app**: el informe abre desde la tarjeta del portal y el PDF se baja con el botón. (2) **El "2." del mensaje del 15:23 sigue cortado** y sin responder. (3) La versión 0.1.254 **no se bumpeó** (§5.2).

**El commit.** **Pendiente**: el owner pidió "Actualizá, sin commit" (10-dic-2026). Los tres documentos quedan actualizados y el árbol **con cambios sin commitear**: 8 archivos modificados y 2 nuevos (`main/plan-informe-pdf.js`, `main/test-plan-informe-1183.js`).

## 📦1185 · El tablero también muestra las actividades sin programar

**Lo que pidió el owner.** (17:35), con la captura del tablero: "en esta seccion solo una tarjeta o grafica esta mostrando tamien las que estan sin programar, debemos hacer que las demas tambien nos muestren las que tienen actividades sin programar".

**Lo que cambió.** (1) **Las cinco tarjetas que contaban celdas ahora dicen cuántas actividades hay SIN PROGRAMAR**: "Avance Mensual", "Cumplimiento Trimestral", "Celdas por Mes y Estado", "Cumplimiento por Categoría" y "Distribución Anual" llevan una pastilla gris ("27 act. sin programar") con el tooltip de por qué no están en la gráfica (no tienen mes). (2) **La tarjeta por línea dice QUIÉNES las tienen**: "Cumplimiento por Categoría" marca en gris, bajo el nombre de cada línea, cuántas actividades sin programar tiene esa línea, con la leyenda "Sin programar (act.)"; el marcador va **fuera de la escala de barras** porque son actividades, no celdas. (3) **La cuenta por línea cuadra con el KPI**: el total de los marcadores es el mismo `sinProgramar` de "Actividades por Estado". (4) **La demo dejó de perder el dato**: `applyDemoFallback` mapeaba las categorías sin el campo nuevo, así que el marcador nunca aparecía en la previsualización (la app sí lo mostraba).

**La regla que queda.** Lo que no se puede graficar no se esconde: se dice con su unidad, y donde el desglose tiene una dimensión, el dato se muestra por esa dimensión.

**Verificación.** Test propio **39/39 checks + 7 mordidas** (7 muerden; 0 vacías): `main/test-plan-informe-1183.js`. Tres checks nuevos: las cinco tarjetas dicen la cuenta, la tarjeta por línea la dice por línea, y la suma por línea cuadra con el KPI. Mordida nueva: "las lineas vuelven a esconder las actividades sin programar" → 2 checks rojos. Sellos: `PLAN-20261210-v16-informe` (el iframe) y `PLAN-20261210-v14-informe` (el archivo de lógica).

**Batería global.** 225 tests, 221 en verde: los mismos 4 rojos de antes (el cache-bust de los anexos, real y de otra ronda, y el artefacto del runner con los tres "cards-v2"). **Cero regresiones.**

**Lo que queda para el owner.** (1) **Mirarlo en la app**: el tablero con el dato real (27 sin programar). (2) El commit de toda la ronda sigue pendiente: el owner pidió "Actualizá, sin commit".

## 📦1186 · Las actividades pendientes dicen a qué grupo pertenecen

**Lo que pidió el owner.** (18:19), con la captura de la sección 5 del Informe Gerencial: "las actividades pendients deben poder identificarse a que grupo padre o subgrupo pertenece".

**Lo que cambió.** (1) **Cada pendiente dice su ruta completa**: "Profesional SST · MEDICINA PREVENTIVA Y DEL TRABAJO › SVE - Desorden Musculo Esqueletico › Planear · Dic" — grupo padre (nivel 1), subgrupo (nivel 2) y fase (nivel 3). (2) **La ruta no se inventó ni se pidió al árbol**: se armó con la lista plana de items, que sí trae el nivel de cada fila, porque el árbol de la vista APLANA los grupos (las fases Planear/Hacer/Verificar quedan al lado del subgrupo) y con él no se puede mostrar la jerarquía completa. (3) **El PDF dice lo mismo**: la ruta va en su propia línea, debajo del nombre, para que no se mezcle con el responsable. (4) **El nombre de la actividad va crudo en el dato y lo escapa quien lo dibuja**: antes se insertaba sin escapar en el HTML de la pantalla (un "&" del Excel se comía el HTML).

**La regla que queda.** Un dato que se recoge y se tira en el camino es un dato que no existe: si la función ya lo tiene, la que arma la ficha lo copia. Y una jerarquía que la vista aplana se arma desde la fuente, no desde el árbol.

**Verificación.** Test propio **42/42 checks + 8 mordidas** (8 muerden; 0 vacías): `main/test-plan-informe-1183.js`. Checks nuevos: la ficha lleva la ruta (padre > subgrupo > fase), la pantalla la muestra y el PDF la dice. Mordida nueva: "las pendientes vuelven a esconder el grupo" → 3 checks rojos. La mordida de 📦1182 ("la fila de encabezado se cuenta como actividad") se **re-apuntó** con un ancla única: su ancla apareció dos veces al agregar la función nueva y la mutación dejó de aplicar (§7.3). Sellos: `PLAN-20261210-v17-informe` (el iframe) y `PLAN-20261210-v15-informe` (el archivo de lógica).

**Con el dato real del cliente.** El Excel de Tempoactiva 2026 tiene 105 actividades; sus 27 pendientes se reparten en **12 rutas distintas** (SVE - Covid, SVE - Desorden Musculo Esqueletico, SVE - Psicosocial, Incidentes y las que cuelgan del grupo padre directo). El PDF de prueba se armó con ese dato y se LEYÓ con pdf.js: la ruta sale en cada pendiente y el separador "›" sobrevive a la fuente estándar.

**Batería global.** 225 tests, 221 en verde: los mismos 4 rojos de antes (el cache-bust de los anexos, real y de otra ronda, y el artefacto del runner con los tres "cards-v2"). **Cero regresiones.**

**Lo que queda para el owner.** (1) **Mirarlo en la app**: la sección 5 del informe, con la ruta de cada pendiente. (2) El commit de la ronda lo autorizó el owner a las 18:53 ("actualiza documentacion y realiza comit y push") y quedó en **`96b802e6`** (📦1187).

## 📦1187 · Las actividades pendientes van en una tarjeta por grupo

**Lo que pidió el owner.** (18:35), viendo la sección 5 del Informe Gerencial: "ok esta bine, pero me gustaria ver las actividades dentro de una tarjeta que me indique que pertenece a ese grupo en lugar de indicarlo dentro de cada actividad".

**Lo que cambió.** (1) **La sección 5 ahora es un conjunto de TARJETAS POR GRUPO**: cada tarjeta dice el grupo al que pertenecen las actividades de adentro ("MEDICINA PREVENTIVA Y DEL TRABAJO › SVE - Desorden Musculo Esqueletico › Planear") y su cuenta ("3 act. · 3 celdas"); la ruta NO se repite en cada actividad (la línea de cada una quedó con responsable, mes y celdas pendientes). (2) **La ruta se arma una sola vez, en la vista**: `gruposDePendientesInforme()` agrupa las pendientes por su ruta y arma las cuentas; el PDF **dibuja** los grupos que le llegan, no los calcula (si no llegan, dibuja la lista sola y no se rompe). (3) **La tarjeta que tiene meses ya cerrados se marca en rojo** (borde izquierdo) y la cuenta va al lado del título. (4) **El PDF quedó con la misma forma**: el título del grupo y su cuenta en la misma línea, las actividades indentadas adentro, y sigue paginando.

**La regla que queda.** Un dato que se repite en cada fila es ruido: se agrupa. Y el módulo que dibuja el documento recibe las cosas ARMADAS (los grupos y sus cuentas), porque un PDF que agrupa por su cuenta puede mentir.

**Verificación.** Test propio **46/46 checks + 9 mordidas** (9 muerden; 0 vacías): `main/test-plan-informe-1183.js`. Checks nuevos: la ruta va en la tarjeta y NO en cada actividad (13e), hay una tarjeta por grupo y cada una dice su ruta (13f), las cuentas de las tarjetas cuadran con el total (13g), la tarjeta de un grupo con meses ya cerrados se marca en rojo (13h), el PDF agrupa (20d) y el PDF sin grupos no se rompe (20e). Mordida nueva: "las pendientes vuelven a un solo grupo" → 1 check rojo. Sellos: `PLAN-20261210-v18-informe` (el iframe) y `PLAN-20261210-v16-informe` (el archivo de lógica).

**Con el dato real del cliente.** El Excel de Tempoactiva 2026 reparte sus 27 pendientes en **12 tarjetas de grupo**, que se ven tanto en pantalla como en el PDF de prueba (que se armó con ese dato y se leyó con pdf.js: el título del grupo y su cuenta salen en la misma línea, y las actividades van indentadas).

**Batería global.** 225 tests, 221 en verde: los mismos 4 rojos de antes (el cache-bust de los anexos, real y de otra ronda, y el artefacto del runner con los tres "cards-v2"). **Cero regresiones.**

**El commit y el push.** La ronda completa (📦1183-1187) queda en **`96b802e6`** (11 archivos, +1967 / −21) en `Dev-Port`, y esta anotación en el commit de documentación. El owner lo autorizó a las 18:53 con "actualiza documentacion y realiza comit y push". El **`96b802e6` quedó pusheado** a `origin/Dev-Port` (de `34b11f29` a `96b802e6`), verificado con `git ls-remote origin Dev-Port` (no con la referencia local, que dice lo que se pusheó, no lo que hay en el remoto); esta anotación viaja en el commit de documentación, que se pushea encima. **No se bumpeó la versión** (§5.2: la 0.1.254 sigue igual) y **no se llevó a `Dev`**: `origin/Dev` sigue en `58c28bfb` y la rama local `Dev` en `cfb1272e`.

## 📦1188 · La tabla de líneas sin total falso, y el botón de exportar siempre a la vista

**Lo que pidió el owner.** (18:58), con la captura de la sección 4 del Informe Gerencial: "esta tabla esta mal diseñada da a entedder que el total seria verificacion porque esta en resaltado y con negrita debes corregirlo para que no se de a entender esto la tabla solo esta recontando lo que ya sabemos, agrega la funcion de exportar con su boton funcional para exportar el informe a pdf".

**Lo que cambió.** (1) **La regla "la última fila es el total" era GENÉRICA y llegaba a las dos tablas del informe**: en la mensual (que tiene fila TOTAL) estaba bien, y en la de líneas (que NO tiene total) la última fila —"VERIFICACIÓN Y MEJORAMIENTO"— salía en negrita y resaltada, y se leía como el total del plan. Ahora la regla vive solo en la tabla que trae fila TOTAL (la mensual, con su clase `--total`) y la de líneas queda con sus 4 líneas planas. El PDF nunca tuvo el problema: el total mensual se agrega explícitamente. (2) **El botón de exportar ya existía pero no se veía**: el "Descargar PDF" del encabezado se iba con el scroll del documento largo (el log de la app no tenía ni una sola entrada del informe: nunca se había descargado). Ahora **el encabezado del informe queda pegado** (`sticky`) al scroll del módulo, así que el botón está siempre a la vista. (3) **La cadena del informe se verificó de punta a punta**: el clic pide el PDF con el dato real → el renderer lo enruta → el preload lo expone → el proceso principal lo arma → se escribe el archivo → se lee el archivo y dice los números.

**La regla que queda.** Una regla de estilo que depende de la posición (`:last-child`) solo vale si todas las tablas que la reciben significan lo mismo. Y un botón que existe pero se va con el scroll no es un botón: o se pega, o no está.

**Verificación.** Test propio **57/57 checks + 13 mordidas** (13 muerden; 0 vacías): `main/test-plan-informe-1183.js`. Checks nuevos: la tabla de líneas no inventa una fila de total (31), la mensual es la única con estilo de total (32), no hay ninguna regla de "última fila" para todas las tablas (33), la del total sigue (34), el botón existe y avisa dónde quedó el informe (35-37), el encabezado queda pegado (38), la cadena es la misma en las cuatro capas (39) y el PDF que pide el botón **se guarda en disco y se lee** (40-41). Mordidas nuevas: "la última fila de la tabla de líneas vuelve a salir como un total", "el botón de exportar deja de pedir el PDF", "el botón pide el PDF sin datos" y "el encabezado deja de quedar pegado". Sellos: `PLAN-20261210-v19-informe` (el iframe) y `PLAN-20261210-v17-informe` (el archivo de lógica).

**Con el dato real del cliente.** La tabla de líneas muestra sus 4 líneas planas (MEDICINA PREVENTIVA 209/20, SEGURIDAD INDUSTRIAL 35/2, HIGIENE INDUSTRIAL 2/0, VERIFICACIÓN Y MEJORAMIENTO 11/5) y el PDF sale con su TOTAL mensual (257/27/90%) y SIN total en la sección 4. Se dejó el PDF de prueba generado con ese dato (3 páginas).

**Batería global.** 225 tests, 221 en verde: los mismos 4 rojos de antes (el cache-bust de los anexos, real y de otra ronda, y el artefacto del runner con los tres 'cards-v2'). **Cero regresiones.**

## 📦1189 · Las pendientes agrupadas por grupo padre, con una tarjeta por programa

**Lo que pidió el owner.** "cuando se agrupan solo deben tener cuatro grupos, que son los grupos padres, medicina preventiva seguridad industrial higiene industrial y verificacion, si existen programas dentro de esos grupos padres se deben crear otra card o tarjeta para indicar que ese grupo padre tiene otros o varios subgrupos".

**Lo que cambió.** (1) **La agrupación ahora es por grupo PADRE (nivel 1) y, si ese padre tiene PROGRAMAS (nivel 2) con pendientes, cada programa es su propia tarjeta**. Antes era una tarjeta por ruta completa (padre > programa > fase) y salían 12. Con el Excel del cliente ahora son **7**: los 3 grupos padres que tienen pendientes (Higiene Industrial no aparece: no tiene ninguna) y 4 tarjetas de programa. (2) **Cada pendiente sale una sola vez**: la del padre si es del padre, la del programa si está dentro de uno (2 + 10 + 5 + 3 + 5 + 0 + 2 = 27). El owner lo fijó en el cuestionario de la ronda. (3) **El grupo padre avisa cuántos programas tiene** ("3 programas con pendientes"), y si no tiene actividad propia **no dice "0 act. · 0 celdas"** (suena a que no tiene nada pendiente): dice "Sin actividad propia pendiente · 1 programa con pendientes" (es el caso de SEGURIDAD INDUSTRIAL, cuyas 2 pendientes están en el programa "Incidentes"). (4) **La fase (Planear/Hacer/Verificar/Actuar) dejó de ser un nivel de tarjeta** y bajó a la línea de cada actividad, para no perderla. (5) **El PDF quedó con la misma forma**: el grupo padre en gris y el programa en negrita, la nota del padre, la cuenta al lado del título y la fase en la línea de la actividad.

**La regla que queda.** El nivel de agrupación lo elige el owner, y el dato se arma a ese nivel. El nivel que no agrupa (la fase) baja a la línea. Y un grupo sin actividad propia no puede fingir un cero: lo dice.

**Verificación.** Test propio **63/63 checks + 15 mordidas** (15 muerden; 0 vacías): `main/test-plan-informe-1183.js`. Checks nuevos: las tarjetas son el padre y su programa (13i), cada pendiente sale una sola vez (13j), el padre avisa sus programas (13k), un padre sin actividad propia no inventa la cuenta de 0 (13l), un padre sin pendientes no tiene tarjeta (13m) y el PDF dice lo mismo (20f). El fixture pasó a tener los **tres niveles** (grupo > programa > fase), como el plan real: con dos niveles la mordida "vuelven a agruparse por la fase" no muerde. Mordidas nuevas: "las pendientes vuelven a agruparse por la fase" y "el grupo padre deja de avisar cuantos programas tiene"; la de "un solo grupo" se re-apuntó a su ancla nueva (§7.3). Sellos: `PLAN-20261210-v20-informe` (el iframe) y `PLAN-20261210-v18-informe` (el archivo de lógica).

**Con el dato real del cliente.** 27 pendientes → 7 tarjetas, vistas tanto en pantalla como en el PDF de prueba (3 páginas, que se leyó con pdf.js: el padre con su nota, los cuatro programas con su cuenta y la fase en cada línea).

**Batería global.** 225 tests, 221 en verde: los mismos 4 rojos de antes (el cache-bust de los anexos, real y de otra ronda, y el artefacto del runner con los tres 'cards-v2'). **Cero regresiones.**

**El commit.** Las dos rondas quedan en **`ba0d7a90`** (5 archivos, +397 / −60) en `Dev-Port`, y esta anotación en el commit de documentación. **No se bumpeó la versión** (§5.2: la 0.1.254 sigue igual), **no se pusheó** (el owner autorizó "documentos y commit", no el push) y **no se llevó a `Dev`**: `origin/Dev` sigue en `58c28bfb` y la rama local `Dev` en `cfb1272e`.
## 📦1190 · El Informe Gerencial tiene su PROPIA pantalla

**Lo que pidió el owner.** (09:05), con la captura del módulo: "el informe gerencial lo metiste dentro e la interfas de plan de trabajo anual sst, y no deberia, cuando ingresamos a la card de informe gerencial es que esta debe teener su propia interfas, debes trasladar la seccion que agregaste a plan de trabajo para que informe viva solo, pero siga funcionando".

**Lo que cambió.** (1) **El Informe Gerencial ya no es una pestaña del tablero**: es su propia pantalla (`plan-informe.html`), con su propio encabezado ("Informe Gerencial", la empresa, el año), su propio documento y sus propios botones ("Ver Plan de Trabajo" y "Volver"). La tarjeta del portal abre esa pantalla; el tablero quedó con sus dos pestañas (Dashboard de Avance y Cronograma). (2) **El motor de datos se COMPARTIÓ, no se duplicó**: el cálculo (KPI, árbol, celdas, meses cerrados) vive ahora en `plan-datos.js`, que cargan las DOS pantallas; por eso el informe y el tablero dicen **los mismos números** (284 / 257 / 27 / 90%) y no hay una segunda cuenta que pueda contradecir a la primera. (3) **Cada pantalla expone su `rebuildFromData()`** en `window`, porque el motor (que es global) la llama al cargar el año: la vista redibuja tablero y gantt, el informe redibuja el documento. (4) **El botón "Ver Plan de Trabajo"** del informe le pide al portal que abra el tablero (`plan-trabajo-ver-plan`, un caso nuevo en el listener dedicado del renderer), y **"Volver"** devuelve al portal del Plan de Trabajo (el mismo mensaje que usa el tablero). (5) **El PDF no se tocó**: el botón "Descargar PDF" sigue en el encabezado pegado del documento y la cadena vista → renderer → preload → main es la misma.

**La regla que queda.** Una pantalla que se saca de otra no se lleva el cálculo: el motor se comparte (un archivo) y cada pantalla expone su `rebuildFromData` en `window`. Y dentro de un iframe, la ruta de un `<script>` es relativa a la carpeta del iframe, no a la raíz de la app. **Y el aire también es diseño**: el encabezado de la interfaz y la hoja del documento no se tocan (36 px de separación, 20 px en móvil).

**Verificación.** Test propio **68/68 checks + 19 mordidas** (19 muerden; 0 vacías): `main/test-plan-informe-1183.js`. Checks nuevos: el tablero ya no tiene la pestaña del informe (2), el informe es una pantalla propia (3), el tablero no vuelve a meterlo dentro (3b), la tarjeta abre la pantalla nueva (42), las dos pantallas cargan el MISMO motor (43), el KPI se calcula en UN solo lugar (44), cada pantalla expone su `rebuildFromData` (45) y el botón "Ver Plan de Trabajo" le pide al portal abrir el tablero (46), y el encabezado de la interfaz se despega de la hoja del documento (47). Mordidas nuevas: "el informe vuelve a meterse dentro del tablero", "las dos pantallas dejan de compartir el motor (el KPI se cuenta dos veces)" y "el tablero vuelve a una tercera pestana en vez de una pantalla propia" y "el encabezado de la interfaz vuelve a pegarse al documento"; y las que apuntaban al cálculo se re-apuntaron a `plan-datos.js` o a `plan-informe.html` (§7.3). Sellos: `PLAN-20261210-v21-plan` (el iframe del tablero), `PLAN-20261210-v2-informe` (el iframe del informe), `PLAN-20261210-v19-informe` (el archivo de lógica) y `PLAN-20261210-v1-datos` (el motor).

**Los tests afectados, re-apuntados.** (1) `test-plan-coherencia-1182.js` (54/54 + 16 mordidas): el motor (`esc`, `buildArbol`, `computeDerived`) se extrae de `plan-datos.js` y las mordidas que lo tocaban apuntan ahí. (2) `test-plan-kpi-cards-v2.js` (120/120 + 23 mordidas): el check de `scrollIntoView` ahora mira el CÓDIGO de los tres archivos del módulo y no el HTML entero (trampa 405), y el dataset de muestra se lee del motor. (3) `test-plan-trabajo-guardado-1161.js` (25/25 + 11 mordidas): `cargarAnio` vive en el motor. (4) `test-plan-xls-copia-1166.js` (35/35 + 8 mordidas): la detección de archivos (la que prefiere la copia `.xlsx`) vive en el motor. (5) `test-plan-colapsable-1180.js` (26/26) y `test-plan-ciclo-mes-1181.js` (25/25): los dos se cayeron al bajar la versión del sello y se corrigió bumpeando la versión (trampa 404), no re-apuntando el test.

**Con el dato real del cliente.** La pantalla nueva muestra los mismos números que el tablero (284 celdas con marca · 257 ejecutadas · 27 pendientes · 0 vencidas · 90% · 105 actividades) y las **7 tarjetas de pendientes** de 📦1189 (3 de grupo padre + 4 de programa), con la fase en la línea de cada actividad. El PDF de prueba con ese dato sale igual (3 páginas, leído con pdf.js).

**Batería global.** 225 tests, 221 en verde: los mismos 4 rojos de antes (el cache-bust de los anexos y el artefacto del runner con los tres "cards-v2"). **Cero regresiones.**

**Lo que queda para el owner.** (1) **Mirarlo en la app**: entrar a la tarjeta "Informe Gerencial" del portal y ver la pantalla nueva; de ahí, "Ver Plan de Trabajo" y "Volver". (2) El commit: la ronda está lista para commitear (código + documentación) cuando el owner lo diga.
## 📦1191 · Clonar periodos con la interfaz de la app

**Lo que pidió el owner.** (10:03), con la captura del módulo y del recuadro gris del sistema: "actualiza el diseño de la interfas para clonar periodos para tambien sea moerna y esta a ytono con mi app".

**Lo que cambió.** (1) **El diálogo nativo se fue**: el `confirm()` de Electron (el recuadro gris con el nombre de la app) se reemplazó por `KairConfirm`, el modal que ya usan los demás módulos (`assets/js/kair-confirm.js`, cargado en `index.html`), y los `alert()` por `KairConfirm.alert` y `KAIRToast.show`. En la portada no queda ni un diálogo nativo. (2) **El modal dice qué pasa**: "Clonar el plan 2026 → 2027", con el archivo de ORIGEN y el de NUEVO (el nombre exacto que se va a crear) y la nota de que el original no se toca. (3) **El clon ahora es real**: la copia la hace el proceso principal con `duplicate-budget-file` (el mismo camino que el tablero), en vez de leer y escribir un Excel con un nombre fijo (`Plan_Trabajo_2025.xlsx`) que en la carpeta del cliente nunca existió. (4) **La portada aprendió a leer los planes**: la píldora "Año Activo" mostraba el `2025` escrito a mano en el HTML porque la detección preguntaba `detect-years-request`, un mensaje que nadie atendía (el `await` quedaba colgado para siempre); ahora usa el contrato que ya funciona (`find-submodule-path` + `get-documents-in-folder`) y muestra el año real. (5) **Sello**: `plan-home.js?v=PLAN-20261210-v5-informe` (era v4).

**La regla que queda.** Un diálogo del sistema no es un diálogo de la app: si la pantalla pide una confirmación, usa KairConfirm (que sabe dibujarse en el documento del padre) y avisa con KAIRToast. Y un `postMessage` que nadie atiende no falla: deja el `await` colgado para siempre, y un valor fijo en el HTML disimula el hueco.

**Verificación.** Test propio **15/15 checks + 6 mordidas** (6 muerden; 0 vacías): `main/test-plan-clonar-1191.js`. El portal se MONTA en jsdom (§7.2b) con el puente simulado, y el `confirm`/`alert` nativos se STUBEAN para que LANZEN: si un código vuelve a usarlos, el test se cae. Checks: no hay `confirm()` nativo (2), la confirmación es con el modal de la app (3), el modal dice el archivo de origen y el de nuevo (4), la copia la hace `duplicate-budget-file` con el año destino (5), el original no se reescribe a mano (6), el éxito se avisa con el toast y no con un alert (7), la píldora muestra el año real (8), no quedan alerts de las tarjetas (9), al cancelar no se clona (10), si el proceso principal falla la pantalla avisa y NO dice que sí (11), sin planes avisa y no clona (12), el portal busca los planes por el contrato real (13), el renderer tiene el puente (14) y el portal conserva su sello (15). Mordidas: "el clon vuelve al `confirm()` nativo", "el clon deja de decir qué archivo se va a crear", "el clon vuelve a copiar el Excel a mano", "la portada vuelve a preguntar los años por un mensaje que nadie atiende", "el modal de clon vuelve a ser un sí/no a ciegas" y "la pantalla miente: dice que clonó aunque el proceso principal falle".

**Mirado en pantalla.** Con el modal REAL de la app (los tokens y los estilos globales de `index.html`): el diálogo se ve como los del resto de la app (icono de información, tarjeta redondeada, "Cancelar" y "Sí, clonar"), el detalle muestra ORIGEN y NUEVO, y al confirmar salta el toast verde "Plan 2027 creado: GI-FO-045 PLAN DE TRABAJO ANUAL 2027 SST.xlsx".

**Batería global.** 226 tests, 222 en verde: los mismos 4 rojos de antes (el cache-bust de los anexos y los tres "cards-v2"). **Cero regresiones.**

**Cola para la próxima jornada.** (1) **Mirarlo en la app**: entrar al Plan de Trabajo Anual, la píldora "Año Activo" debe decir el año real (2026) y la tarjeta "Clonar Plan" debe abrir el modal nuevo. (2) **El commit**: las rondas 📦1190 y 📦1191 están listas (código + documentación), esperando la palabra del owner. (3) **El "2." del mensaje del owner del 15:23 sigue cortado**: si era otra validación, hay que incluirla. (4) **El push de `Dev-Port`**: los commits `ba0d7a90` y `bec35511` (📦1188-1189) siguen sin pushear, y los de 📦1190-1191 se sumarán cuando lo autorice. (5) El **push a `Dev`**, si el owner lo quiere: `origin/Dev` sigue en `58c28bfb` (📦1180-1181). (6) La rama local `Dev` sigue vieja: no se tocó. (7) Los 4 rojos de la batería siguen siendo los de antes. (8) La **"P" de la fila de encabezado "Contratistas y Proveedores"** del Excel del cliente, si el owner quiere ese archivo limpio.

## 📦1192 · Exportar Plan con los periodos y el formato

**Lo que pidió el owner.** (10:38), con la captura del módulo: "podemos mejorar y estructurar la funcion y card de exportar plan ya que solo veo que exporta un año pero si tengo otros periodos?".

**Lo que cambió.** (1) **La tarjeta dejó de ser un aviso**: "Exportar Plan" abría un modal que decía "Se generará un archivo Excel/PDF del plan de trabajo vigente" y no exportaba NADA (trampa 374). Ahora abre un modal estructurado con las tarjetas de periodo del tablero (📄 Éste se rehizo en esa forma: la estructura la comparte con el tablero). (2) **Los periodos son los REALES**: el modal lista los años que hay en la carpeta del submódulo, cada uno con el nombre de su archivo ("2026 · GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xlsx"), multi-seleccionables, con el más reciente marcado por defecto. (3) **El formato se elige**: "Excel del plan" (copia del archivo del periodo) o "Informe gerencial (PDF)" (el documento con indicadores). (4) **El Excel se copia de verdad**: `download-document` (lee los bytes) → `showSaveDialog` (el owner elige dónde) → `upload-document` (escribe); el original NO se toca y un "cancelar" se avisa como cancelación, no como error. (5) **El PDF lo arma la pantalla del Informe Gerencial** (es la que tiene el dato y el cálculo): el portal le pide un PDF por periodo con `&exportar=2025,2026` en el URL del iframe, y esa pantalla recarga el año y vuelve a calcular antes de cada PDF. (6) **El portal se inicializa aunque el DOM ya esté cargado** (`document.readyState`): el script se inyecta después del `DOMContentLoaded`, así que la inicialización nunca corría y la píldora "Año Activo" se quedaba en el 2025 escrito a mano en el HTML. (7) **Sellos**: `plan-home.html?v=PLAN-20261210-v3-informe`, `plan-home.js?v=PLAN-20261210-v6-informe`, `plan-informe.html?v=PLAN-20261210-v3-informe`, `plan-trabajo-logic.js?v=PLAN-20261210-v20-informe`.

**La regla que queda.** Un botón que dice "exportar" exporta: el aviso de mentira se borra y el modal se arma con los datos que hay en el disco. Exportar es COPIAR (el original no se toca) y el destino lo elige el dueño. Y un script que se inyecta después del DOMContentLoaded no puede esperar al DOMContentLoaded: el evento ya pasó.

**Verificación.** Test propio **17/17 checks + 6 mordidas** (6 muerden; 0 vacías): `main/test-plan-exportar-1192.js`. El portal se MONTA en jsdom (§7.2b) con el puente `postMessage` simulado, el puente `electronAPI` (download + diálogo de guardado + escritura) simulado y los diálogos de la app stubbeados. Checks: el modal se abre sin caerse (1), el modal existe en el portal (2), un checkbox por periodo encontrado y en orden (3), el modal dice el archivo de cada periodo (4), los dos formatos (5), el modal reutiliza el diálogo de la app (6), al exportar se copian los archivos (7), la copia se escribe con el nombre y la carpeta que eligió el owner (8), el original no se toca (9), el resultado se avisa con el toast (10), sin periodos marcados no se exporta nada y se avisa (11), el PDF se pide a la pantalla del Informe (12), el Informe arma un PDF por periodo (13), el portal pasa los periodos (14), el puente tiene lo que hace falta (15), el portal se inicializa con el DOM ya cargado (16) y el modal no inventa datos (17). Mordidas: "la tarjeta vuelve a ser un aviso de un solo año", "el modal deja de listar los periodos", "la copia del Excel deja de preguntar dónde guardarla", "el PDF deja de delegar en la pantalla del Informe", "la pantalla del Informe solo saca el PDF del primer periodo" y "el portal vuelve a esperar un DOMContentLoaded que ya pasó".

**Mirado en pantalla.** En el preview del portal (tokens y estilos globales de la app): el modal se ve como los del resto de la app (icono de exportar, tarjeta redondeada, "Cancelar" y "Exportar"), con los dos periodos listados y su archivo, los dos formatos con su descripción, el 2026 marcado por defecto y el formato Excel seleccionado. Al marcar los dos periodos y pulsar "Exportar" el modal se cierra y saltan los toasts verdes "Plan 2026 exportado", "Plan 2025 exportado" y "Se exportaron 2 periodos".

**Batería global.** 227 tests, 223 en verde, 4 con fallos. Los mismos 4 rojos de antes: test-cache-bust-anexos-1083.js · test-evaluacion-inicial-cards-v2.js · test-gestion-integral-cards-v2.js · test-verificacion-cards-v2.js. **Cero regresiones.**

**Cola para la próxima jornada.** (1) **Mirarlo en la app**: entrar al Plan de Trabajo Anual, la tarjeta "Exportar Plan" debe abrir el modal con los periodos de la carpeta y el formato; el Excel se copia a donde se elija y el PDF sale uno por periodo. (2) **El commit**: las rondas 📦1190, 📦1190b, 📦1191 y 📦1192 están listas (código + documentación), esperando la palabra del owner. (3) **El "2." del mensaje del owner del 15:23 sigue cortado**: si era otra validación, hay que incluirla. (4) **El push de `Dev-Port`**: los commits `ba0d7a90` y `bec35511` (📦1188-1189) siguen sin pushear, y los de 📦1190-1192 se sumarán cuando lo autorice. (5) El **push a `Dev`**, si el owner lo quiere: `origin/Dev` sigue en `58c28bfb` (📦1180-1181). (6) La rama local `Dev` sigue vieja: no se tocó. (7) Los 4 rojos de la batería siguen siendo los de antes. (8) La **"P" de la fila de encabezado "Contratistas y Proveedores"** del Excel del cliente, si el owner quiere ese archivo limpio. (9) **Carpetas vacías basura** en `C:\Proyectos de programação\SG-SST-E` (las del `write` con la ruta mal escrita): el lanzador de papelera no las puede borrar porque quedan fuera del workspace; se pueden borrar a mano.
## 📦1193 · El modal de clonar y el de exportar con la misma estructura del tablero

**Lo que pidió el owner.** (11:23), con la captura del selector de periodos de la pantalla de Plan de Trabajo: "perfeciono que la apariencia visual para clonar sea la misma que esta en la pantalla de plan de trabajo como la que te muestro, y adicional con esta misma estructura trabaja exportar plan".

**Lo que cambió.** (1) **Una sola fuente de la apariencia**: el CSS del modal (`.kair-overlay`, `.kair-modal`, `.kair-years`, `.kair-year`, el botón, la nota) se extrajo a `modules/gestion-integral/plan-trabajo/plan-modal.css`, que cargan el tablero (dentro de su iframe) y el portal (en el documento principal). (2) **El modal de clonar** ya no es el diálogo genérico de la app: es el mismo selector de periodos del tablero —tarjetas con el ícono de documento, el año en grande, el check azul en la seleccionada y el archivo debajo—, con la X de cerrar, el botón azul "Clonar Plan Actual a Nuevo Año" y una nota al pie que dice qué archivo se va a crear y con qué año. El owner **ELIGE** el plan a clonar (antes se clonaba el año activo sin preguntar). (3) **El modal de exportar** trabaja con la misma estructura: tarjetas de periodo (multi-selección, el más reciente marcado), tarjetas de formato (Excel del plan / Informe gerencial) y el botón azul "Exportar". (4) **Los tokens del portal y los del tablero no son los mismos** (`--kair-text-2` es #4d5b75 en el portal y #748096 en el tablero): el CSS compartido fija los valores del tablero dentro del overlay para que los dos modales se vean EXACTAMENTE igual. (5) **Las tarjetas no pueden ensanchar la columna**: `min-width:0` y el nombre del archivo cortado con puntos suspensivos, si no el modal salía con scroll horizontal. (6) **Sellos**: `plan-home.html?v=PLAN-20261210-v4-informe`, `plan-home.js?v=PLAN-20261210-v8-informe`, `plan-trabajo-logic.js?v=PLAN-20261210-v22-informe`, `plan-modal.css?v=PLAN-20261210-v1-modal`.

**La regla que queda.** Dos pantallas que tienen que verse iguales comparten el CSS, no una copia: el CSS va en un archivo, se acota al contenedor que lo monta y hay un check que obliga a que replique las medidas del tablero (si el tablero cambia el modal, el portal cambia con él).

**Verificación.** El test del 1192 queda en **22/22 checks + 11 mordidas** (11 muerden; 0 vacías) y el 1191 se re-apunta a la estructura nueva: **18/18 checks + 6 mordidas** (6 muerden; 0 vacías). El 1183 suma dos checks: el CSS compartido replica las medidas del modal del tablero y fija los mismos tokens. Los checks que miraban el modal viejo (los checkboxes del 1192, el KairConfirm del 1191) se re-apuntaron, no se borraron (§7.3).

**Mirado en pantalla.** En el preview del portal: el modal de clonar sale igualito al de la captura del owner (tarjetas 2026 y 2025 con el check azul en la seleccionada, la X arriba a la derecha, el botón azul "Clonar Plan Actual a Nuevo Año" y la nota con el nombre exacto del archivo nuevo) y el de exportar usa la misma estructura con las tarjetas de periodo y de formato. Exportando los dos periodos saltan los toasts verdes "Plan 2026 exportado", "Plan 2025 exportado" y "Se exportaron 2 periodos".

**Batería global.** 227 tests, 222 en verde, 5 con fallos. Los mismos 4 rojos de antes (el cache-bust de los anexos y los tres "cards-v2") más uno de OTRO módulo: "test-gestion-humana-seguimiento-seleccion.js" terminó sus 332 checks OK pero el runner lo cortó a los 120 s de límite (aislado tarda 84 s: es un test lento que va justo al límite y se pasó por la carga de la máquina, no por este cambio). **Cero regresiones del módulo.**

## 📦1194 · Pase de pulido sobre las interfaces nuevas (contraste, foco y copy)

**Lo que pidió el owner.** (11:23): "utiliza la skill impeccable para terminar de realizar los ajustes a las nuevas interfaces visuales para las secciones trabajadas".

**Lo que cambió.** (1) **Los grises del modal NO pasaban el estándar de lectura (WCAG AA)**: los que heredaba del tablero (`--kair-text-2` #748096 = 3.98:1 y `--kair-text-3` #9AA4B8 = 2.51:1 sobre blanco) dejaban el subtítulo y la nota del pie casi ilegibles; ahora el CSS compartido y el tablero usan #5C6B85 (5.39:1) y #6B7689 (4.59:1), así los dos lados se ven iguales Y se leen. (2) **El estándar se mide, no se supone**: el check 32 del 1183 ahora CALCULA la razón de contraste con la fórmula de WCAG y falla si baja de 4.5:1. (3) **Lo que es botón muestra el foco**: las tarjetas de periodo, la X de cerrar y el botón primario son `<button>` y sin `:focus-visible` el teclado no mostraba dónde estaba. (4) **La nota del pie dice lo que va a pasar**: decía "Se crea una copia del archivo del periodo" para los DOS formatos, pero con PDF no hay copia (se genera un informe): la nota cambia con el formato elegido. (5) **Todo diálogo se cierra con Escape**: el de exportar escuchaba la tecla y el de clonar NO (el owner tenía que buscar la X) — defecto real que salió en la verificación visual y que se corrigió. (6) **El texto de las tarjetas dice qué hace la acción**: "Exportar uno o varios periodos en Excel o PDF" y "Crear una copia de un año del Plan de Trabajo"; los dos bloques del modal de exportar van rotulados igual ("Periodos" y "Formato"). (7) **En el documento, la línea de lectura y la jerarquía**: el texto del Informe Gerencial se limita a 74 caracteres por línea (`max-width` en `ch`) y las seis secciones quedan en `h3` bajo el `h2` del título del documento y el `h1` de la pantalla (sin saltos de nivel; un check lo ata). (8) **Sellos subidos** (los archivos de esta ronda cambiaron): `plan-home.html?v=...v5-informe`, `plan-home.js?v=...v9-informe`, `plan-informe.html?v=...v5-informe`, `plan-modal.css?v=...v2-modal`, `plan-trabajo-logic.js?v=...v23-informe` y el tablero en `plan-view.html?v=PLAN-20261210-v22-plan`.

**La regla que queda.** Una interfaz nueva se revisa contra el estándar MEDIDO, no contra el ojo: el contraste se calcula (WCAG AA, 4.5:1 para texto normal), lo que es botón muestra el foco, la jerarquía de títulos no salta, el texto del pie dice lo que va a pasar según la opción elegida y todo diálogo se cierra con Escape.

**Verificación.** El 1183 sube a **73/73 checks + 20 mordidas** (el check 32 viejo, que solo comparaba el hex del token, se re-apunta a que se MIDA el contraste; se suman el 33 (los mismos grises en el tablero), el 34 (anillo de foco) y el 48 (la jerarquía no salta)). El 1192 sube a **24/24 checks + 13 mordidas** (el 23: los dos bloques rotulados igual; el 24: la nota cambia con el formato). El 1191 sube a **19/19 checks + 7 mordidas** (el 19: Escape cierra el modal de clonar). Los checks que anclaban en el sello viejo se re-apuntaron, no se borraron (§7.3).

**Mirado en pantalla.** En el preview del portal: el modal de clonar sale con el subtítulo y la nota legibles, las tarjetas 2026 y 2025 con el check azul en la seleccionada y el archivo cortado con puntos suspensivos (sin scroll horizontal), el botón azul y la nota con el nombre exacto del archivo nuevo. El de exportar muestra los dos bloques rotulados ("PERIODOS" y "FORMATO"), las tarjetas de periodo y de formato, y la nota que cambia al elegir el PDF ("Se genera un informe en PDF por cada periodo elegido"). Con Escape los dos modales se cierran (antes el de clonar se quedaba abierto). En la pantalla del Informe Gerencial el texto ya no es una línea de 140 caracteres: se lee en bloques de 74.  **Batería global.** 227 tests, 223 en verde, 4 con fallos: los mismos 4 rojos de siempre (test-cache-bust-anexos-1083.js · test-evaluacion-inicial-cards-v2.js · test-gestion-integral-cards-v2.js · test-verificacion-cards-v2.js). **Cero regresiones del módulo.**

**Cola para la próxima jornada.** (1) **Mirarlo en la app**: el portal, el modal de clonar, el de exportar y la pantalla del Informe. (2) **El commit**: las rondas 📦1190, 📦1190b, 📦1191, 📦1192, 📦1193 y 📦1194 están listas (código + documentación), esperando la palabra del owner. (3) **El "2." del mensaje del owner del 15:23 sigue cortado**: si era otra validación, hay que incluirla. (4) **El push de `Dev-Port`**: los commits `ba0d7a90` y `bec35511` (📦1188-1189) siguen sin pushear. (5) El **push a `Dev`**, si el owner lo quiere: `origin/Dev` sigue en `58c28bfb` (📦1180-1181). (6) La rama local `Dev` sigue vieja: no se tocó. (7) Los 4 rojos de la batería siguen siendo los de antes. (8) La **"P" de la fila de encabezado "Contratistas y Proveedores"** del Excel del cliente, si el owner quiere ese archivo limpio. (9) **Carpetas vacías basura** en `C:\Proyectos de programação\SG-SST-E`: el lanzador de papelera no las puede borrar porque quedan fuera del workspace; se pueden borrar a mano. (10) **Pendiente de decisión**: el `--kair-muted` global del sistema de diseño (#748096) también da 3.98:1 sobre blanco (no pasa AA para texto normal): en esta ronda solo se corrigió el de las interfaces nuevas, porque tocar el token global cambia toda la app.

## 📦1195 · Exportar Plan: el clic se ve, el aviso dice dónde y el botón respira

**Lo que pidió el owner.** (12:39), con la captura del modal de exportar: "con la misma skill de impeccable ajusta los espacios entre las cards y el botón de exportar, una anotación, al hacer click en exportar no pasa nada sigue todo igual en la interfaz, realmente se hace la exportación, no veo ningún mensaje de fondo notificación que nos indique que se realizó con éxito? y dónde se va a exportar?".

**Lo que se encontró.** (1) **La exportación NO se estaba haciendo**: en el log de la app (`%APPDATA%/sgsst-electron-app/logs/main.log`) no hay NI UNA línea del proceso principal (`download-document`), o sea que el flujo ni siquiera llegó a leer el archivo. (2) **El pie del modal no existía en el CSS compartido**: `.kair-modal__foot` (el margen que separa las tarjetas del botón) estaba solo en el tablero, así que en el portal el botón salía PEGADO a las tarjetas. (3) **El manejador se enganchaba una sola vez al cargar el script**: como el HTML del portal se inyecta con `innerHTML`, si se vuelve a inyectar el botón vivo queda sin `onclick` y el clic no hace nada (sin error, sin aviso).

**Lo que cambió.** (1) **Los botones se enganchan al ABRIR el modal** (`_enlazarBotonesExportar` / `_enlazarBotonesClonar`): el botón vivo siempre tiene su manejador. (2) **El botón dice que está trabajando**: "Exportando…", deshabilitado y con `aria-busy`, y vuelve a su texto al terminar. (3) **La ruta del archivo se pide por el puente DIRECTO** (`api.getFilePath` del preload) y no por el `postMessage`: un mensaje que nadie atiende deja el `await` colgado y el clic mudo (trampa 407). (4) **El aviso del éxito dice DÓNDE quedó el archivo**: "Plan 2026 exportado en C:\…\2.4.1 Plan de Trabajo Anual\". (5) **La nota del modal lo dice también**: "Se crea una COPIA del archivo del periodo y te deja elegir dónde guardarla. El plan original no se toca." (con PDF: "Se genera un informe en PDF por cada periodo elegido y te deja elegir dónde guardarlo."). (6) **El diálogo nativo se abre POR DELANTE de la ventana** (`dialog.showSaveDialog(BrowserWindow.getFocusedWindow(), …)`): sin la ventana padre, en Windows puede quedar detrás de la app. (7) **Rastro en el log de la app** (canal `planLog`): el `console.log` del renderer no llega al archivo, y sin esto no hay forma de saber hasta dónde llegó una exportación. (8) **El pie del modal entró al CSS compartido** con las medidas del tablero (`display:flex`, `margin-top:22px`, `gap:9px`): el botón ya tiene 22 px de aire y la nota se lee debajo. (9) **Sellos**: `plan-home.html?v=…v6-informe`, `plan-home.js?v=…v10-informe`, `plan-modal.css?v=…v3-modal`, `plan-trabajo-logic.js?v=…v24-informe`.

**La regla que queda.** Un botón que hace algo tiene que mostrar que lo está haciendo y decir dónde quedó lo que hizo; el manejador se engancha al nodo vivo (no a un nodo que puede desaparecer) y, para lo que el proceso principal ya tiene, se usa el puente directo en vez del mensaje que otro tiene que atender.

**Verificación.** El 1192 sube a **29/29 checks + 15 mordidas** (15 muerden; 0 vacías): el 25 (el clic LLEGA al botón: se prueba el botón de verdad, no el texto del código), el 26 (mientras exporta el botón dice "Exportando" y no se puede volver a pulsar), el 27 (el aviso dice dónde quedó el archivo), el 28 (si la exportación falla, el Dueño ve el aviso: nunca un clic mudo) y el 29 (la nota dice que el archivo se guarda donde él elija). El 1183 sube a **73/73 checks + 20 mordidas** (el 31 ahora compara también el pie del modal: `display`, `margin-top` y `gap`). El 1191 sigue en **19/19 + 7** y el 1182 en **54/54 + 16**. Los checks que anclaban en el texto viejo de la nota y en los sellos se re-apuntaron, no se borraron (§7.3).

**Mirado en pantalla.** En el preview del portal: el modal de exportar sale con los dos bloques ("PERIODOS" y "FORMATO"), las tarjetas, **22 px de aire entre las tarjetas y el botón** y la nota nueva debajo ("Se crea una COPIA del archivo del periodo y te deja elegir dónde guardarla. El plan original no se toca."). Al pulsar "Exportar" el modal se cierra, el botón entra en "Exportando…", el archivo se copia y salta el toast verde "Plan 2026 exportado en C:/EMPRESA/2. Gestion Integral/2.4.1 Plan de Trabajo Anual/".  **Batería global.** 227 tests, 223 en verde, 4 con fallos: los mismos 4 rojos de siempre (test-cache-bust-anexos-1083.js · test-evaluacion-inicial-cards-v2.js · test-gestion-integral-cards-v2.js · test-verificacion-cards-v2.js). **Cero regresiones del módulo.**

**Dónde se va a exportar.** Con Excel, la app abre el diálogo de guardado de Windows y el Dueño elige la carpeta y el nombre; por defecto se ofrece una **copia** ("GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST (copia).xlsx") en la misma carpeta del plan, y el archivo original nunca se toca. Con PDF, la pantalla del Informe Gerencial arma un PDF por cada periodo y aparece el mismo diálogo de guardado. Si el Dueño cancela, se avisa "Exportación del plan 2026 cancelada" (no es un fallo).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: abrir el Plan de Trabajo → "Exportar Plan" → elegir un periodo y "Excel del plan" → "Exportar"; debe salir el diálogo de guardado de Windows y, al final, el toast verde con la carpeta. (2) **El commit**: la ronda 📦1195 está lista, esperando la palabra del owner (📦1190-1194 ya quedaron commiteadas). (3) **El push de `Dev-Port`**: sigue pendiente de "pushea". (4) La rama local `Dev` no se toca. (5) Los 4 rojos de la batería siguen siendo los de antes. (6) La **"P" de la fila de encabezado "Contratistas y Proveedores"** del Excel del cliente, si el owner quiere ese archivo limpio. (7) **Carpetas vacías basura** en `C:\Proyectos de programação\SG-SST-E`: hay que borrarlas a mano. (8) El `--kair-muted` global (#748096, 3.98:1) sigue sin corregir: es un cambio de toda la app y espera su decisión.

## 📦1196 · El home del Plan de Trabajo con la visual de cards del home de Presupuesto

**Lo que pidió el owner.** (13:15), con la captura del home de Presupuesto: "así como tenemos implementado la visual de card sobre en el home de presupuesto podemos hacerlo en plan de trabajo home".

**Lo que cambió.** (1) **Las dos secciones del portal pasan al bloque con marco** (`.kair-block`: encabezado fuera + panel dentro), el MISMO patrón que ya usan el home de Presupuesto y el selector: "Plan e importación" (las dos tarjetas grandes) y "Gestión y configuración" (las seis herramientas), cada uno con su chip, su bajada y su panel. El marco NO se redefine en el portal: se hereda de `shared/kair-components.css`, que `index.html` carga globalmente (una copia mide distinto en cada pantalla). (2) **Las tarjetas grandes llevan la flecha** que dice "esto se abre", con el padding derecho que le deja el sitio (3.25rem) y el mismo color del home de Presupuesto; sobre la tarjeta oscura va en blanco roto, porque contra el azul el gris del token se pierde. (3) **Las dos rejillas se adaptan** (`auto-fit` + `minmax`) y el breakpoint del 768px quedó solo para el encabezado: el grid ya se ajusta solo. (4) **El CSS muerto se fue**: el título de "Herramientas" y su contenedor con margen propio quedaron sin uso (ahora son el encabezado y el panel del bloque). (5) **Y de paso se encontró y se corrigió el velo**: el overlay del modal, cerrado solo con `opacity:0`, seguía pintando su `backdrop-filter: blur(3px)` y velaba + desenfocaba la pantalla ENTERA (en Chromium el `backdrop-filter` se aplica aunque el elemento sea transparente): el Plan se veía borroso, con el modal de fondo, mientras el home de Presupuesto se veía nítido. Ahora el overlay cerrado es `visibility:hidden` (con el retardo para que el fundido no se corte), en el CSS compartido Y en la copia del tablero, con la paridad atada en el check 31 del 1183. (6) **Sellos**: `plan-home.html?v=…v7-informe`, `plan-modal.css?v=…v4-modal`, `plan-view.html?v=…v23-plan`, `plan-trabajo-logic.js?v=…v25-informe`.

**La regla que queda.** Cuando una pantalla tiene que verse como otra, se copia el PATRÓN y no el CSS (el bloque con marco es el compartido, no una copia por pantalla); y un overlay cerrado tiene que dejar de PINTAR, no solo de recibir clics: si se queda en el documento, su `backdrop-filter` vela la pantalla entera y el Dueño ve una app borrosa sin que ningún error lo diga.

**Verificación.** El test nuevo `test-plan-home-cards-1196.js` sube a **22/22 checks + 6 mordidas** (6 muerden; 0 vacías): el bloque con marco en las dos secciones, que el marco NO se duplique en el portal, que la app cargue el CSS compartido (si no, el portal sale sin marco y sin error), la flecha con su borde de 2px y su sitio, el contraste de la flecha clara contra el blanco (3.98:1, de elemento gráfico), las dos rejillas adaptativas, que las ocho tarjetas conserven su acción, y que el overlay cerrado no se pinte en el portal NI en el tablero. El 1183 sube a **73/73 + 20** (el check 31 ahora compara también `visibility` y `backdrop-filter` del overlay), el 1192 sigue en **29/29 + 15**, el 1191 en **19/19 + 7** y el 1182 en **54/54 + 16**. Los checks que anclaban en los sellos viejos se re-apuntaron, no se borraron (§7.3).

**Mirado en pantalla.** En el preview del portal: la página se ve NÍTIDA (antes salía velada y borrosa), el bloque "Plan e importación" con su marco, la tarjeta oscura con la flecha blanca y la blanca con su flecha gris, el bloque "Gestión y configuración" con las seis herramientas dentro del panel, y el modal de exportar abriendo con sus periodos, su formato, el botón y los 22 px de aire.  **Batería global.** 228 tests, 224 en verde, 4 con fallos: los mismos 4 rojos de siempre (test-cache-bust-anexos-1083.js · test-evaluacion-inicial-cards-v2.js · test-gestion-integral-cards-v2.js · test-verificacion-cards-v2.js). **Cero regresiones del módulo.**

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Plan de Trabajo → el home tiene que salir nítido, con los dos bloques con marco; abrir "Exportar Plan" y "Clonar Plan" (los dos modales). (2) **El commit**: las rondas 📦1195 y 📦1196 están listas, esperando la palabra del owner. (3) **El push de `Dev-Port`**: sigue pendiente de "pushea". (4) La rama local `Dev` no se toca. (5) La **"P" de la fila de encabezado "Contratistas y Proveedores"** del Excel del cliente, si el owner quiere ese archivo limpio. (6) **Carpetas vacías basura** en `C:\Proyectos de programação\SG-SST-E`: hay que borrarlas a mano. (7) El `--kair-muted` global (#748096, 3.98:1) sigue sin corregir: es un cambio de toda la app y espera su decisión. (8) El home de Presupuesto tiene un detalle menor: al pasar el mouse por la tarjeta blanca su flecha se pone blanca y desaparece (el hover usa `--surface-card`); el Plan lo hace en azul. Se puede arreglar junto, si el owner quiere.

### 📦1196 (segunda parte) · El CSS del portal acotado al contenedor y el aire del portal medido

**Lo que encontró el owner.** (13:35): "al ingresar a plan de trabajo hay como un pequeño bug visual, puedes revisar que todo este correctamente".

**Lo que se revisó, con medición.** (1) **El overlay cerrado velaba la app entera**: con solo `opacity:0`, el `backdrop-filter` sigue pintándose en Chromium, así que al entrar al módulo el sidebar y el header salían velados y borrosos (aislado en el preview: con `backdrop-filter:none` el velo desaparece). **Ya corregido** en la primera parte de la ronda (`visibility:hidden`). (2) **El `body {}` del portal era una regla de la app entera**: el fragmento se inyecta con `innerHTML` en el documento principal, así que sus reglas sin acotar alcanzan a toda la app. Medido: el `body { font-family; color; background }` del portal es el MISMO que ya pone `shared/kair-components.css` para toda la app, o sea que era redundante (y además se llevaba por delante `outline:none` en cada elemento de la app). Ahora lo único acotado al contenedor es la tipografía y el color del texto, que son del portal. (3) **Y al acotarlo, el primer intento ROMPIÓ el portal**: `#plan-portal-container * { margin: 0; padding: 0 }` (especificidad de ID) le ganó a las clases del propio portal y le borró el aire — medido: `.plan-portal` (padding 0), `.kair-block` (margin 0), `.kair-block__head` (margin 0) y `.kair-block__panel` (padding 0). Corregido dejando el reset global de la app (que no tiene ID) y acotando solo la tipografía (trampa 416). (4) **El preview no cargaba las fuentes de texto**: los títulos se veían con la fuente del sistema y no con Manrope/DM Sans como en la app — la maqueta mentía. Arreglado (ahora copia `google-fonts.css` y los .woff2). (5) **El portal aguanta los anchos reales**: medido a 1000, 900 y 800 px, sin desbordes, con las rejillas adaptando (2/3/2 columnas) y sin que la bajada de los bloques se corte. (6) **Los sellos**: `plan-home.html?v=…v8-informe`, `plan-trabajo-logic.js?v=…v26-informe`.

**La regla que queda.** Un fragmento que se inyecta en el documento principal declara en SU contenedor y no en el `body`; y cuando se acota una regla a un ID, hay que recordar que el ID le gana a la clase: acotar un reset no es resetear, es borrar el aire del bloque.

**Verificación.** El test del paquete sube a **25/25 checks + 8 mordidas** **Batería global.** 229 tests, 225 en verde, 4 con fallos: los mismos 4 rojos de siempre (test-cache-bust-anexos-1083.js · test-evaluacion-inicial-cards-v2.js · test-gestion-integral-cards-v2.js · test-verificacion-cards-v2.js). **Cero regresiones del módulo.** (El conteo incluye el test nuevo de 📦1197 —Capacitaciones— que otra sesión está cerrando en paralelo; el de esta ronda es `test-plan-home-cards-1196.js`.) (8 muerden; 0 vacías): los dos nuevos fijan que el portal no tenga reglas sin acotar (una regla `body` o `*` suelta le cambia el estilo a la app) y que no tenga un reset acotado por ID (que le borraría el relleno al propio portal). El 1183 sigue en **73/73 + 20**, el 1192 en **29/29 + 15**, el 1191 en **19/19 + 7** y el 1182 en **54/54 + 16**; los checks que anclaban en los sellos viejos se re-apuntaron, no se borraron (§7.3).

### 📦1197 · El home de Accidentes (3.2.2) con cards dentro de cards

**Lo que pidió el owner.** (14:11), con la captura del home de "Investigación de Accidentes e Incidentes" (Gestión de la Salud · 3.2.2): "ahora con accidente de trabajo las cards dentro de cards como ya lo hicimos antes". En la captura los dos KPI seguían siendo tarjetas PLANAS (0 PENDIENTES / 41 COMPLETADAS: ícono + número + rótulo).

**Lo que cambió.** (1) **Los dos KPI del home dejan de ser planos**: la EXTERNA lleva el tono suave y el pie, la INTERNA (clara) el rótulo, el valor + chip, la bajada y la curva — el mismo patrón ya aprobado en el Panel de Control (📦1118), el Plan de Trabajo (📦1124) y el Archivo de Retención (📦1126). (2) **Todo con los tokens del MÓDULO**: el 3.2.2 tiene su propia isla (`.inv-portal-scope` con su bloque `[data-theme="dark"]`), así que los tokens nuevos (`--invp-track` para el tono de la externa, `--invp-text-2` para el texto, `--invp-amber-ink` / `--invp-green-ink` para los chips) se declaran en el bloque claro Y en el oscuro: el modo oscuro sale gratis y no se inventa una isla nueva (§4). (3) **El texto nuevo pasa AA**: el gris del módulo (#748096 = 3,98:1) no alcanza para texto normal, así que las cards usan un token propio (#5b6b8c = 5,35:1 en claro; en oscuro 7,5:1). (4) **La curva va en línea de puntos** porque este KPI no trae desglose por mes, y hay una NOTA debajo que lo explica: un cero dibujado sería una curva inventada (trampa 374). (5) **El pie de cada card FILTRA el listado de verdad**: "Ver las pendientes" abre el listado con el filtro PENDIENTES y "Ver las completadas" con COMPLETADAS (el filtro viaja por el `postMessage` → el padre → el URL del iframe del listado → el visor, que lo aplica al abrir). El botón grande "Ver Investigaciones" sigue abriendo el listado completo (`todas`). (6) **El chip dice el estado real**: "Al día" / "Requieren informe" / "Con informe final" — el criterio del módulo (`investigacion_handlers.js`: `hasInforme` → `completada`), no una frase de adorno; y la bajada dice el dato ("Ninguna pendiente: todas tienen informe final.", "41 de 41 con informe final: cerradas."). (7) **Si las estadísticas no llegan, la card lo dice**: guion en vez de 0 y el aviso "No se pudieron leer las estadísticas. Recarga la pantalla…". (8) **Sellos**: `investigacion-home.js?v=INV-20261211-v2-cards`, `investigaciones-viewer.js?v=INV-20261211-v2-filtro` y los tres iframes de `investigacion-accidentes-logic.js` (`investigacion-home.html?v=INV-20261211-v2-cards`, `investigaciones-view.html?v=INV-20261211-v2-filtro`).

**La regla que queda.** Cuando una visual aprobada se lleva a otro módulo, se copia el PATRÓN y se reescribe con los tokens de ESE módulo (que es lo que hace que su tema oscuro salga gratis); y una card sin dato dibuja la ausencia —línea de puntos y nota—, nunca un cero.

**Verificación.** El test nuevo `main/test-investigacion-cards-1197.js`: **43/43 checks + 13 mordidas** (13 muerden, 0 vacías). Cubre: la estructura de las dos cards (externa con tono suave y pie, interna con rótulo, valor + chip, bajada y curva); que el pie sea un `<button>` con la flecha; que el color salga de tokens (cero hex en las reglas nuevas y los tokens declarados en el bloque claro Y en el oscuro); el contraste AA del texto, del pie y de los dos chips en claro y en oscuro; que la curva sea la línea de puntos y NO una serie inventada, y que no se estire (viewBox 600×34, escala uniforme); que el chip diga el estado real y que el criterio del módulo siga siendo "completada = con informe final"; que el filtro viaje del pie al listado y que solo se acepten "pendiente" y "completada"; y que sin datos la card muestre un guion y no un 0. La pantalla **montada** en jsdom se prueba con el JS real (los números, el chip y la bajada entran bien, y el caso de error NO muestra un 0). El test previo del módulo (`tests/investigacion-accidentes/test-premium.js`) sigue en **43/43** sin re-apuntar nada: los ids de los valores, los handlers y los dos `class="invp-action "` se conservaron.

**Mirado en pantalla.** En el preview del home (puerto 8740, el padre responde como `renderer.js`): los dos KPI salen como cards —externa gris suave, interna blanca, rótulo e ícono arriba, valor + chip, bajada y la curva punteada al pie de la interna, y el pie con la flecha—; el botón "Ver las pendientes" manda `{action: ver-investigaciones, filtro: pendiente}` y el de las completadas `filtro: completada` (el grande, `todas`). Medido: card de 213 px, interna de 166 px, curva de 31 px, pie de 39 px, sin desborde horizontal; a 600 px la rejilla pasa a 1 columna sin desbordes. En el modo oscuro del módulo la card invierte sola (externa #141d2e, interna #1a2334, chips verdes legibles).

**Batería global.** 230 tests, 226 en verde, 4 con fallos: los mismos 4 rojos de siempre (test-cache-bust-anexos-1083.js · test-evaluacion-inicial-cards-v2.js · test-gestion-integral-cards-v2.js · test-verificacion-cards-v2.js). **Cero regresiones del módulo.** (El conteo incluye el test nuevo de esta ronda, `test-investigacion-cards-1197.js`.)

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión de la Salud → 3.2.2 → el home tiene que salir con las dos cards; "Ver las pendientes" y "Ver las completadas" tienen que abrir el listado ya filtrado. (2) **El commit**: hecho — las tres rondas quedaron en el `5a5b9865` y se pushearon a `origin/Dev-Port` (ver la nota de cierre de esta jornada). (3) **El push a `Dev`**: no se hizo; `origin/Dev` quedó en `58c28bfb` y `Dev-Port` va 9 commits adelante. (4) La rama local `Dev` no se toca. (5) **Opcional**: este KPI se podría abrir a una curva REAL de 12 meses si el handler `investigacion-accidentes-get-stats` devolviera el desglose por mes (hoy solo devuelve `pendientes`, `completadas` y `total`); con eso la línea de puntos dejaría de ser necesaria. (6) La **"P" de la fila de encabezado "Contratistas y Proveedores"** del Excel del cliente, si el owner quiere ese archivo limpio. (7) **Carpetas vacías basura** en `C:\Proyectos de programación\SG-SST-E`: hay que borrarlas a mano. (8) El `--kair-muted` global (#748096, 3,98:1) sigue sin corregir: es un cambio de toda la app y espera su decisión.

### 📦 1195-1197 · Cierre de la jornada: el commit, el push y el estado del remoto

**El commit y el push.** Las cuatro rondas de esta tarde (📦1195 exportar el Plan con el aviso de la ruta, 📦1196 el home del Plan con la visual del home de Presupuesto, 📦1196b el velo y el aire del portal, 📦1197 el home de Accidentes con card dentro de card) quedaron en un solo commit de código: el **`5a5b9865`** (18 archivos, +1650 / −167), con los dos tests nuevos del paquete (`test-plan-home-cards-1196.js` y `test-investigacion-cards-1197.js`). Se **pusheó** a `origin/Dev-Port` (antes `0e68eaaa`) y quedó verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`5a5b9865`**. La anotación de esta nota viaja en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash). **La versión NO se bumpeó**: `package.json` sigue en `0.1.254`, porque el owner no pidió bump (§5.2).

**El remoto, medido.** `origin/Dev-Port` = `5a5b9865` y `origin/Dev` = `58c28bfb`: **`Dev-Port` va 9 commits adelante de `Dev`**, o sea que el trabajo de esta jornada está en `Dev-Port` y **no** en `Dev`. La rama local `Dev` quedó como estaba (76 commits detrás de su remoto). Promover `Dev-Port` a `Dev` es un paso aparte y **no** se hizo: el owner autorizó "commit y push" del trabajo de estas rondas, que es lo que vive en la rama de trabajo.

**Lo que en el árbol es de otra sesión.** `sgsst-electron-app/design_system.md`, `modules/recursos/capacitaciones/cap-home.css`, `cap-home.html`, `capacitaciones-portal-logic.js`, `tests/cap-home-e2e.js` y `main/test-cap-home-bloques-1197.js` (el 📦1197 de Capacitaciones) los está tocando **otra sesión en paralelo**: no se tocaron ni se commitearon aquí.

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Plan de Trabajo → "Exportar Plan" (el botón tiene que mostrar "Exportando…" y el aviso tiene que decir la CARPETA donde quedó el archivo) y el home del Plan nítido, con los dos bloques con marco; Gestión de la Salud → 3.2.2 → las dos cards y los pies filtrando el listado. (2) **Reiniciar la app**: lo de 📦1195 toca `preload.js` y `main.js`, así que la app del owner (corriendo desde las 12:36) tiene que reiniciarse para que ese puente exista. (3) **El push a `Dev`**: `origin/Dev` quedó en `58c28bfb` y `Dev-Port` va 9 commits adelante — si hay que promoverlo, es una orden aparte. (4) **La curva real de 12 meses** del KPI de Accidentes: si el handler `investigacion-accidentes-get-stats` devolviera el desglose por mes (hoy solo devuelve `pendientes`, `completadas` y `total`), la línea de puntos dejaría de ser necesaria. (5) La **"P" de la fila de encabezado "Contratistas y Proveedores"** del Excel del cliente, si el owner quiere ese archivo limpio. (6) **Carpetas vacías basura** en `C:\Proyectos de programación\SG-SST-E`: hay que borrarlas a mano. (7) El `--kair-muted` global (#748096, 3,98:1) sigue sin corregir: es un cambio de toda la app y espera su decisión. (8) El **"2."** del mensaje del owner del 15:23 sigue cortado y sin responder.

### 📦1198 · El home de Capacitaciones con las cards del home de Presupuesto

**Lo que pidió el owner.** Después de ver el home de Presupuesto con los bloques con marco ("card sobre card"), pidió aplicar la misma visual en Capacitaciones (Recursos · 1.2.1) y que se le avisara al terminar.

**Lo que cambió.** (1) **Las dos tarjetas grandes dejan de estar sueltas**: pasan a un bloque con marco ("Cronograma de capacitaciones"), el patrón que ya usan el home de Presupuesto (📦824-ui) y el del Plan de Trabajo (📦1196): encabezado afuera y panel adentro. (2) **Se agrega un segundo bloque** ("Herramientas de capacitación") con cuatro accesos que ya existían como manejadores en `cap-home.js` (importar desde Excel, exportar cronograma, matriz de formación y registro de asistencia): hoy avisan "Función: …", igual que antes de este paquete, y la estructura ya queda lista para cablearlos. (3) **Las tarjetas grandes llevan la flecha** que dice "esto se abre", con el relleno derecho de 3.25rem que le deja el sitio; sobre la tarjeta azul va en blanco al 78 %, porque el gris del token se pierde contra el azul. (4) **Las dos rejillas se adaptan** (`auto-fit` + `minmax`): antes la de las tarjetas grandes era `repeat(2, 1fr)` fija, que se apretaba en ventana angosta. (5) **Todo el CSS del portal queda acotado a `.cap-home`**: este fragmento se inyecta con `innerHTML` en el documento principal (no es iframe), así que `.main-action-card`, `.action-card`, `.action-title` y `.action-desc` sin prefijo se filtraban a las demás vistas — la misma fuga que 📦759, 📦766 y 📦810 corrigieron. (6) **El modo oscuro deja de escribirse a mano**: se van los overrides `[data-theme^="dark"]` con hex sueltos y todo sale de los tokens `--kair-*`, que ya tienen variante `dark` y `dark-legacy` (📦887). (7) **Sellos**: `cap-home.css?v=CAP-20261211-v1-bloques`, `cap-home.html?v=CAP-20261211-v1-bloques` y `capacitaciones-portal-logic.js?v=CAP-20261211-v1-bloques`.

**El bug que apareció al verificar (y que no se veía en el código).** El fragmento pedía `kair-design-tokens.css` y `kair-components.css` con el sello del **27-sep**, ANTERIOR a 📦887. Como el fragmento se inyecta DESPUÉS de los `<link>` de `index.html`, esa copia vieja ganaba por orden de cascada y habría dejado Capacitaciones sin los tonos oscuros — justo lo que el rediseño usaba. Ahora pide los mismos sellos que `index.html` (`recursos887-fix1` y `recursos887`), y el test lo vigila con una mordida propia.

**El sello de `index.html` viajó en el commit anterior.** El `5a5b9865` de la otra ronda incluyó `index.html` y se llevó puesto el sello de este paquete (ya estaba aplicado en el árbol, como corresponde a un trabajo en paralelo); por eso este commit no vuelve a tocarlo. Los seis archivos del commit de código son los tres del módulo (cap-home.html, cap-home.css, capacitaciones-portal-logic.js), el E2E actualizado, el test nuevo y design_system.md; los dos documentos van en el commit de cierre.

**La regla que queda.** Un fragmento que se inyecta en el documento principal pide las hojas compartidas con el MISMO sello que el shell: si el sello difiere, son dos recursos distintos y el viejo gana por estar más abajo. Y un paquete que solo cambia la cara de una pantalla igual se mira **medido**, porque el modo oscuro se rompe por cascada sin que nada avise.

**Verificación.** El test nuevo `main/test-cap-home-bloques-1198.js`: **24/24 checks + 7 mordidas** (7 muerden; 0 vacías). Cubre: los dos bloques con encabezado (chip, título y bajada) y panel; que el marco NO se duplique en el portal (se hereda de `shared/kair-components.css`) y que `index.html` lo cargue (si no, el portal sale sin marco y sin error); la flecha de 2px con su relleno derecho y su contraste; las dos rejillas adaptativas; las seis tarjetas con su acción; que ninguna regla de tarjeta quede sin scope; el EOL LF; el barrido de CJK y cirílico; y los tres sellos de caché, incluido el nuevo de las hojas compartidas. `tests/cap-home-e2e.js` se actualizó a la estructura nueva (ya no fija `repeat(2, 1fr)` ni las tarjetas sueltas) y sigue en verde.

**Mirado en pantalla.** Arnés `main/_preview-cap-home-1198.js` (temporal, en `.gitignore`): monta el fragmento real con las tres hojas y mide a **1600, 1366 y 1000 px** en claro, `dark` y `dark-legacy` → **9/9 mediciones**. Sin desborde horizontal en ningún ancho ni tema; panel y tarjeta del mismo tono; en los dos oscuros el panel se oscurece; flecha dibujada con contraste de 3,78 a 5,69; títulos 15,97 en claro y 8,67 en oscuro; las dos tarjetas grandes con el mismo alto; 744 de 1506 px útiles por tarjeta; herramientas en 4 / 4 / 3 columnas; iconos de 50 y 42 px; ningún SVG gigante.

**Batería global.** 230 tests, 226 en verde, 4 con fallos: los mismos 4 rojos de siempre (`test-cache-bust-anexos-1083.js` · `test-evaluacion-inicial-cards-v2.js` · `test-gestion-integral-cards-v2.js` · `test-verificacion-cards-v2.js`), que ya fallaban en HEAD limpio. En el runner oficial este paquete entra como `[39/230] test-cap-home-bloques-1198.js 24/24 (1146ms)`. **Cero regresiones del módulo.**

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Recursos → 1.2.1, en los tres temas y a 1600/1366/1000. (2) **Las cuatro herramientas avisan** "Función: …": cuando esas funciones existan, se cablean sin tocar la estructura. (3) **El gris de la casa sigue en 3,98:1** y el de las migas en 2,1:1 en claro: son tokens de toda la app y este paquete NO los toca para no romper la paridad con Presupuesto y el Plan; si se corrigen, van las tres pantallas juntas. (4) **La numeración**: la nota de cierre de la ronda anterior llamó a este paquete 📦1197, número que esa misma ronda usó para el home de Accidentes; queda como **📦1198** para no repetir número.

### 📦1199 · El corte del Informe Gerencial: los meses ya cerrados, el "% de cumplimiento a la fecha" y la nota de corte

**Lo que preguntó el owner.** (11:22) "una pregunta en la sección de generar informe del plan de trabajo, como manejaremos las actividades que no se han hecho porque aún estamos en el mes de ejecución, como por ejemplo actualmente estamos en diciembre y no todas están marcadas como cumplidas porque aún no termina el mes o dependen de que termine específicamente el mes?". La respuesta: el mes en curso NO cuenta como vencido (ya venía en el código); lo que faltaba eran el "% que no castiga al plan que va bien" y el bug del año ya cerrado. El owner aprobó los tres cambios ("sí, los tres cambios").

**Lo que cambió.** (1) **La regla de los meses ya cerrados es UNA y vive en el motor**: `mesesCerradosDe(anio)` en `plan-datos.js`; el informe (`mesesCerradosInforme` → `mesesCerradosDelCorte`) y el tablero (`serieKpi`) la usan. Antes cada pantalla tenía su copia y las dos miraban solo "el plan es del año en curso": para un plan de un año YA CERRADO devolvían 0 meses cerrados, y el informe de diciembre generado en enero decía que no había nada vencido, cuando TODAS las pendientes de ese año lo están. (2) **El "% de cumplimiento a la fecha"** (el KPI nuevo `aLaFecha`): mide solo lo que ya debía estar hecho — los meses cerrados — y NO cuenta el mes en curso (ni como deber ni como hecho); convive con el "% de ejecución" del año completo porque responden preguntas distintas. (3) **La nota de corte** al pie del documento, en pantalla y en PDF, con el texto armado UNA vez y viaje en el objeto (`d.corte.texto`): "El corte es el Dic: los 11 meses anteriores están cerrados y sus pendientes cuentan como vencidas. Las del mes en curso (Dic) NO cuentan: todavía hay tiempo dentro del mes para cumplir." (4) **La fila ACUMULADO A LA FECHA** en la tabla mensual, antes del TOTAL (que sigue siendo la última fila y conserva su regla de CSS), con su propia clase; y la tarjeta "Cumplimiento a la fecha" en los indicadores. (5) **Sin dato no es un 0**: si no hay nada que debiera estar hecho, la tarjeta dice "—" y lo dice. (6) **La demo es una foto y su nota habla de SU corte**: su literal de vencidas (87) es el prefijo de los meses ya cerrados de su dataset (lo fija el test 1194), así que el corte de la demo (10 meses · 206 celdas · 58%) y su nota van de la mano — con el reloj, en diciembre, dirían 11 meses y 230 celdas y contradirían a "87 vencidas". (7) **Sellos**: `plan-datos.js?v=PLAN-20261210-v2-datos` (en las dos pantallas), `plan-view.html?v=PLAN-20261210-v24-plan`, `plan-informe.html?v=PLAN-20261210-v6-informe` y `plan-trabajo-logic.js?v=PLAN-20261210-v27-informe` (en `index.html`). (8) **El texto del documento usa TODA la columna** (lo señaló el owner con su captura: "el punto 1 se ve así, igual que el 6... tiene espacio para seguir escribiendo pero no lo hace"): el párrafo estaba capado a `74ch` (538 px) dentro de una columna de 918 px, así que quedaba un vacío de 379 px a la derecha que se leía como "aún le cabe más texto" — y el texto quedaba más angosto que las tablas, las tarjetas y el pie, que sí usan toda la columna (el PDF tampoco lo hace: su texto ocupa todo el área de la página).

**La regla que queda.** La regla de un dato la escribe UNO (el motor) y la usan todas las pantallas que lo necesitan (una copia por pantalla = dos verdades); el "% del año" y el "% de lo que ya debía estar hecho" son dos preguntas distintas y las dos se miden; y el documento le dice al lector dónde está el corte, porque sin eso las pendientes del mes en curso se leen como incumplidas.

**Verificación.** El test nuevo `main/test-plan-corte-1199.js`: **38/38 checks + 12 mordidas** (12 muerden, 0 vacías). Cubre: que la regla esté en el motor y la usen las dos pantallas (que no quede copia propia ni en el informe ni en el tablero); los tres casos de la regla (año en curso = los meses que ya pasaron, año ya cerrado = 12, año que no empieza = 0, y un año que no es un año = 0); que el corte mida solo lo debido (el mes en curso excluido, ni como hecho ni como pendiente); que el "% del año" siga existiendo y sea distinto; que la nota exista, diga cuántos meses cuentan y explique que el mes en curso no cuenta; que el pie la lleve; que la fila del acumulado vaya antes del TOTAL y con su propia clase; que la tarjeta diga el % y de cuántas celdas habla; que sin dato la tarjeta diga "—" y no haya fila de acumulado; y que el PDF diga lo mismo que la pantalla (se arma con el código bajo prueba, se LEE y se compara: la tarjeta, la fila y la nota); y que el texto del documento use toda la columna (que no tenga tope de ancho). El 1183 sigue en **73/73 + 20** (los checks que anclaban en los sellos viejos y en la fila 12 de la tabla se re-apuntaron, no se borraron, §7.3), el coherencia-1182 en **54/54 + 16**, el kpi-cards-v2 en **120/120 + 23** y el plan-home-cards-1196 en **25/25**.

**Mirado en pantalla.** Preview local (puerto 8741) con la pantalla real y el motor real, en modo demo: la tarjeta "CUMPLIMIENTO A LA FECHA 58%" con la bajada "de lo que ya debía estar hecho (119 de 206 celdas)", la tabla mensual con los 12 meses + "ACUMULADO A LA FECHA 119/87/58%" + "TOTAL 119/135/47%" (el acumulado con su fondo propio y el TOTAL el último, en negrita y azul), el pie con la nota de corte y la conclusión con el "% a la fecha" al final ("A la fecha, el cumplimiento es de 58% (119 de 206 celdas que ya debían estar hechas)"). Coherente con las demás tarjetas: "CELDAS VENCIDAS 87". Con el texto real del owner, el resumen pasó de 4 líneas angostas a 3 líneas que ocupan 916 px de los 918 de la columna (medido), sin el vacío de la derecha.

**Batería global.** 231 tests, 227 en verde, 4 con fallos: `test-cache-bust-anexos-1083.js` · `test-evaluacion-inicial-cards-v2.js` · `test-gestion-integral-cards-v2.js` · `test-verificacion-cards-v2.js` (los mismos 4 rojos de siempre, que ya fallaban en HEAD limpio). **Cero regresiones del módulo.**

**El commit y el push.** El código de esta ronda quedó en el **`51c04d57`** (11 archivos, +918 / −48), con el test nuevo del paquete (`test-plan-corte-1199.js`). Se **pusheó** a `origin/Dev-Port` (antes `d9eb892a`) y quedó verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`51c04d57`**. La anotación de esta nota viaja en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash). **La versión NO se bumpeó**: `package.json` sigue en `0.1.254`, porque el owner no pidió bump (§5.2).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Plan de Trabajo → Informe Gerencial → la tarjeta "Cumplimiento a la fecha", la fila del acumulado y el pie con la nota de corte; y **reiniciar la app** para que entre el PDF (lo arma el proceso principal). (2) **El commit y el push**: hechos — el código quedó en el `51c04d57` y los dos commits se pushearon a `origin/Dev-Port` (remoto medido con `git ls-remote`). (3) **El push a `Dev`**: `origin/Dev` quedó en `58c28bfb` y `Dev-Port` va 14 commits adelante — promoverlo es una orden aparte. (4) La rama local `Dev` no se toca. (5) El **"2."** del mensaje del owner del 15:23 sigue cortado y sin responder. (6) La **"P"** de la fila de encabezado "Contratistas y Proveedores" del Excel del cliente, si el owner quiere ese archivo limpio. (7) **Carpetas vacías basura** en `C:\Proyectos de programación\SG-SST-E`: hay que borrarlas a mano. (8) El `--kair-muted` global (#748096, 3,98:1) sigue sin corregir: es un cambio de toda la app y espera su decisión.

### 📦1200 · Inspecciones Sistemáticas: el Excel del botiquín, la fecha de los documentos y el filtrado por empresa

**Lo que pidió el owner.** (17:20) "quiero que revicemos ahora Inspecciones Sistemáticas, utiliza las skills necesarios para la revisión de interfas y de logica para su funcionamiento" — una revisión de interfaces Y de lógica, no un arreglo a ciegas. La de interfaces se hizo con la skill `impeccable` (modo Operate, el del proyecto) y con el módulo **montado** en un navegador para medirlo; la de lógica se delegó a un subagente `verifier` y **cada hallazgo grave se volvió a verificar a mano contra el código y en ejecución** antes de reportarlo (no se reportó nada sin comprobación). Con el informe, el owner autorizó: "Arregla los 3 y los 9 medianos".

**Lo que encontró la revisión (3 graves + 9 medianos).** Los **graves**: (1) **el Excel OFICIAL del botiquín salía VACÍO** (0 de 16 insumos): el puente indexaba cada insumo por `item`, que en el formulario es el NÚMERO ("1.0"), mientras el nombre del elemento vive en `elemento` y la plantilla lo trae en la COLUMNA B — medido con ExcelJS contra el archivo real de `utils/`: 0/16 indexando por `item`, 14/16 por `elemento` y **16/16 normalizando sin acentos** ("VENDAS ELÁSTICAS" y "ALGODÓN" no cruzaban por el tilde); (2) **TODOS los documentos salían con la fecha UN DÍA ANTES** (el PDF, el Excel y la carpeta de archivo): `new Date("2026-12-15")` se interpreta a la medianoche UTC, que en Colombia (UTC-5) es el 14 a las 7 p. m. — la inspección del 10/12 se imprimía **09/12** y la del 1° de enero salía **31/12 del año anterior**. La PANTALLA nunca tuvo el problema (arma la fecha local), así que **pantalla y documento se contradecían**; (3) **el dashboard mezclaba inspecciones de distintos clientes**: el hub pedía la lista sin empresa (`api.listInspections({})`) y el puente solo filtra cuando le llega `companyId` — el Historial sí filtraba (el hub era la excepción) y la tabla de "recientes" ni siquiera mostraba la columna Empresa. Los **medianos**: "Exportar Excel" roto en los 4 formularios y en el detalle (la API solo hacía PDF); el botón **"Exportar PDF" del detalle que nunca se dibujaba** (el header cortaba las acciones a 3 y el detalle define 4, con la principal de última); la fecha por defecto del formulario podía ser **mañana** (a partir de las 7 p. m.); las **observaciones vacías al editar** (el helper traducía `value:` a `setAttribute("value")`, que en un `<textarea>` no pinta nada: el dato estaba, invisible, y si el consultor escribía encima se pisaba lo anterior); la **carga fallida en silencio** que dejaba "Guardar" actualizando el registro con contenido vacío; **dos tarjetas del programa anual que mostraban el mismo número** ("En Proceso" y "Sin Realizar" eran matemáticamente idénticas: `programados − completados` es siempre igual a los meses 'p'); el contador de "este mes" que **excluía el día 1** y contaba meses futuros; los extintores que no cabían en la plantilla (9 filas) **truncados sin aviso**; y la sede ".." que creaba la carpeta **un nivel arriba**.

**Lo que cambió.** (1) **La fecha se arma por partes** (hora local) en todos los lugares: `_partesFecha` en el bridge y en el motor de PDF, `hoyISO()`/`isoDeFecha()` en los tipos, el contador del hub compara año y mes en local, y la fecha por defecto de los 4 formularios es la de HOY. (2) **El botiquín se indexa por `elemento`** (el texto que trae la plantilla) y `norm()` normaliza **sin acentos**; el puente devuelve `omitidos` y un **aviso** que el renderer muestra como advertencia cuando algo no cupo. (3) **El hub pide la lista con la empresa abierta** (igual que el Historial) y el bridge migra los registros heredados como ya hacía. (4) **"Exportar Excel" deja de fallar**: la API implementa el camino del IPC que carga la plantilla oficial y las **seis** pantallas que ofrecen exportar (los 4 formularios, el detalle y el historial) usan la misma; el Historial dejó su copia. (5) **El header dibuja hasta 4 acciones** → el detalle vuelve a tener su "Exportar PDF". (6) **El `<textarea>` con valor se pinta con el valor**: al editar una inspección, las observaciones se ven. (7) **Si la carga del registro falla, se avisa en pantalla y se bloquea el guardado** (banner en el formulario + `save` bloqueada). (8) **Las dos tarjetas del programa miden cosas distintas**: "Sin Realizar" = meses programados sin cerrar (18) y "En Proceso" = actividades con avance parcial (5); la que decía "Inspecciones Realizadas" (68 meses cumplidos) se renombró a "Meses Cumplidos" para no mentir, y su bajada lo dice. (9) **El estado de una actividad lo calcula un solo sitio** (`T.estadoDeActividad`) y lo usan el guardado y el programa anual: antes cada uno lo calculaba por su cuenta.

**Lo que NO se cambió (y por qué).** El owner autorizó "los 3 y los 9 medianos": los hallazgos **de interfaz** quedan fuera y anotados — la **tabla del programa anual se desborda** (938 px de tabla en un contenedor de 850: la columna "Estado" queda cortada a la mitad; a 760 px solo se ven Ene–Ago) y **ningún control del módulo tiene anillo de foco** (`.k-btn`, `.kair-icon-btn`, `.kair-input`, `.kair-textarea`… sin regla `:focus`; solo `.kair-btn` la tiene, global). También queda anotado que **el CSS del módulo se carga DOS veces**: `index.html:575` lo trae con sello `?v=20261014-tokens889-card` y `inspeccion-component.js` busca el `<link>` **sin** el `?v=` → no lo encuentra e inyecta un segundo link SIN SELLO (medido en el DOM). Y que la **regla de los meses ya cerrados** (📦1199) vive en `plan-datos.js`, que `index.html` NO carga → el módulo de inspecciones no puede usarla, y por eso la tercera tarjeta mide actividades y no meses vencidos. **Los tres puntos de interfaz que quedaron anotados ahí (el desborde de la tabla del programa, el anillo de foco y el CSS cargado dos veces) los arregló la ronda 📦1201**, que viene justo después.

**Sellos.** Los 11 archivos JS que cambiaron suben a `?v=20261211-insp-1200` en `index.html` (el CSS del módulo no cambió, así que su sello se queda). Los sellos de los archivos que NO cambiaron (store, router, detalle, app, component) se dejan como estaban: cada URL es independiente. **La ronda 📦1201 volvió a subir el sello de lo que ahí tocó a `?v=20261211-insp-1201`** (incluido el CSS, que en esa ronda sí cambió): el sello final del módulo es el de la 1201.

**Verificación.** El test nuevo `main/test-inspecciones-1200.js`: **34/34 checks + 11 mordidas** (11 muerden, 0 vacías). Corre el **código real**: el bridge con electron simulado (el Excel del botiquín se genera, se LEE con ExcelJS y se comparan las 16 filas con su cantidad, su vencimiento y su estado; el 1° de enero; los extintores que no cupieron; la carpeta archivada; la sede ".."), el renderer en jsdom (hub, programa, plantillas y API montados), el **PDF de verdad con jsPDF** (se genera y se LEE el texto) y un **reloj congelado** (11-dic-2026 a las 9 p. m. hora Colombia, que en UTC ya es el 12) para que el bug de la fecha se reproduzca siempre y el test no dependa de la hora en que corra. Las 11 mordidas revierten un arreglo cada vez y comprueban que el test **se cae**.

**Mirado en pantalla.** Preview local (puerto 8747) con el módulo real y datos de prueba: el programa anual con las cuatro tarjetas nuevas ("79.1% INDICADOR DE CUMPLIMIENTO / 68 de 86 programadas", "68 MESES CUMPLIDOS / Meses cerrados del programa", "18 SIN REALIZAR / Meses programados sin cerrar", "5 EN PROCESO / Actividades con avance parcial"), el detalle con el **"Exportar PDF" de vuelta** en el header, el formulario de botiquín con **las observaciones ya escritas a la vista** y el PDF generado en el navegador con **"10/12/2026"** (antes 09/12).

**Batería global.** 232 tests, 228 en verde, 4 con fallos: **los mismos 4 rojos de siempre** — `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, `20261130-gh-dos-modulos` contra `20261116-contrafirma-nube`, sin relacion con este paquete) y 3 falsos rojos del runner que cuentan las mordidas como checks rojos (`test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]). Los dos tests del modulo, en verde: `test-inspecciones-1200.js` **34/34** (el nuevo) y `test-inspecciones-carpeta.js` **26/26**.

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión de Peligros → 4.2.4 → el hub, el programa anual, el historial, el detalle y un formulario; exportar un botiquín a Excel (que salga con los 16 insumos), a PDF (que salga con la fecha del día) y archivar en la carpeta (que salga en la carpeta del día). (2) **La interfaz del módulo**, que quedó anotada y sin arreglar: el desborde de la tabla del programa y el anillo de foco — **esto lo arregló la ronda 📦1201**, que viene justo después. (3) El **CSS del módulo cargado dos veces** (el segundo sin sello) — **también en la 📦1201**. (4) El **push a `Dev`**: `origin/Dev` quedó en `58c28bfb` y `Dev-Port` va 16 commits adelante — promoverlo es una orden aparte. (5) La **"P"** de la fila de encabezado "Contratistas y Proveedores" del Excel del cliente. (6) Las **carpetas vacías basura** en `C:\Proyectos de programación\SG-SST-E`. (7) El `--kair-muted` global (#748096, 3,98:1) sigue sin corregir: es un cambio de toda la app y espera su decisión. (8) El **"2."** del mensaje del owner del 15:23 sigue cortado y sin responder.

### 📦1201 · Inspecciones Sistemáticas: la interfaz alineada con el design system (los mismos tokens, el mismo header, los mismos bloques, el mismo foco)

**Lo que pidió el owner.** (15:23) "debemos hacer que la interfas visual elementos, botones, acciones, comportamientos esten alienados como ya lo hemos hecho en otros submodulos como capacitaciones, pplan de trabajo, presupuesto, si lo revisas veras que no tenemos y ni esta alineado". El alcance lo eligió él: **"Completa, igual que los otros"** — con accesibilidad incluida.

**Lo que encontró la revisión (la distancia con los tres módulos de referencia).** Los tres (Capacitaciones, Plan de Trabajo y Presupuesto) usan la **misma anatomía de header**: un chip de 44×44 en azul-soft, la miga en 11px, el `h1` en Manrope 800 `clamp(20px,2.2vw,30px)`, la bajada apagada de 640 px, la píldora de estado y el "Volver"; y el cuerpo va en **bloques con marco** (`.kair-block` con su encabezado de chip + título + bajada y su panel), que está declarado **una sola vez** en `shared/kair-components.css`. El módulo de Inspecciones, en cambio: (1) **redefinía los tokens CANÓNICOS** del shell (`--kair-card` #2d3748 contra el #384151 del resto de la app, `--kair-text`, `--kair-shadow-card`, `--kair-transition`): en oscuro había **DOS superficies oscuras distintas** en la misma app; (2) **su CSS era GLOBAL** (~190 reglas sin scope) y `index.html` lo carga DESPUÉS de `styles.css` y de las hojas compartidas → pisaba a `.kair-input`, que usa el diálogo de confirmación de **toda** la app; (3) **cero bloques con marco** (todo era tarjeta suelta) y el header con la anatomía vieja; (4) **tablas sin blindar** (la del programa anual: 938 px de tabla en 850 de contenedor, con la columna "Estado" cortada); (5) **casi sin foco visible** (4 reglas en 2.321 líneas y dos `outline:none` que mataban el anillo); (6) **el CSS se cargaba DOS veces** (el componente buscaba el `<link>` sin `?v=` e inyectaba un segundo, sin sello); (7) **dos familias de botones vivas** (`.k-btn` y `.kair-header__action`) más una copia muerta de `.kair-btn`; y (8) **37 reglas oscuras** con `[data-theme="dark"]` exacto, duplicadas a mano para el `dark-legacy`, con hexes escritos a dedo.

**Lo que cambió.** (1) **El módulo consume los tokens del shell**: los cuatro nombres canónicos ya NO se declaran en el CSS del módulo y sus nombres propios son **alias** (`--kair-primary: var(--kair-blue)`, `--kair-font: var(--kair-font-ui)`, `--kair-radius-md: var(--kair-radius-card)`…), así que el markup y las reglas que los usan siguen funcionando sin renombrar 40+. (2) **Todo el CSS del módulo queda con scope `.kair-app`** (323 selectores, CERO fuera del módulo) y **las familias muertas se borran** (`.k-btn*`, `.kair-header__*`, `.kair-icon-btn`, `.kair-page-header`, `.kair-kpi-strip*`, `.kair-metric-card__*`): cero reglas fuera del módulo. (3) **El oscuro sale 100% de los tokens**: el CSS del módulo **no tiene NI UNA regla de tema** (cero `data-theme`): las bases ya son `var(--kair-*)` y el shell cambia el valor del token. Se borraron las 37 reglas con `[data-theme="dark"]` exacto, las 25 duplicadas para el `dark-legacy` y las 27 que quedaban redundantes. (4) **El header toma la anatomía de los homes**: `kmi-header` con chip 44×44, crumbs (la actual con `aria-current="page"`), título Manrope, bajada, píldora, acciones y "Volver"; las pestañas con `aria-selected`. (5) **El cuerpo va en bloques con marco** (`.kair-block` + `.kair-block__head/__chip/__text/__title/__sub` + `.kair-block__panel`): hub, programa, historial, detalle y los 4 formularios. (6) **Los KPIs usan la tarjeta del shared** (`.kair-metric-card` con `.kair-metric-head/value/desc`; el 📦1202 los pasó a la tarjeta v2, "card dentro de card", con chip, curva y pie) y **los botones son los del shared** (`.kair-btn` + `.kair-btn-primary/ghost/danger`): una sola familia en todo el módulo. (7) **Las tablas quedan blindadas** (`table-layout: fixed` + `min-width: 0` + `max-width: 100%`) y las anchas llevan su `min-width` para scrollear en su wrap en vez de salirse del panel. (8) **El foco se ve**: anillo del sistema (`outline: 2px solid var(--kair-blue)`) en todo el módulo y una regla propia para los inputs, que ya no lo matan. (9) **Accesibilidad**: cada `<label>` apunta a su control (`for` + `id`), cada botón de icono tiene `aria-label` y `title`, el buscador del historial tiene `aria-label` y las tablas llevan sus % de columna. (10) **El CSS se carga UNA vez** (el componente lo busca por ruta) y **las 7 vistas que no tenían flex chain** la reciben (`height: 100%` + `min-height: 0` + `main` con scroll interno). (11) **El chip del tipo en el historial** deja de armarse en línea con el hex del dato (`#dc3545` + "1a") y sale de los tokens (`--kair-red-soft`/`--kair-red-text`, `--kair-blue-*`, `--kair-amber-*`).

**Lo que NO se cambió (y por qué).** La **lógica**: `inspeccion-api.js`, `inspeccion-types.js`, `inspeccion-store.js`, `inspeccion-export-engine.js` y el bridge no se tocaron en esta ronda (el 📦1200 ya los había arreglado). El **hero del programa anual** conservaba su gradiente azul fijo con blanco encima (es una superficie oscura en los dos temas y atarla al token `--kair-blue` la volvería clara en oscuro, con el blanco encima bajando a ~2,2:1) — **eso lo cambió el 📦1202**, que lo pasó al hero del sistema (el azul ink del shared, con pie de barra y score) y borró el gradiente propio. Y el módulo **sigue siendo un `<link>` global** en `index.html`: el modelo de fragmento/iframe de los homes obligaría a duplicar el shared y a sincronizar sellos.

**Sellos.** El CSS del módulo y los 10 JS que cambiaron suben a `?v=20261211-insp-1201` en `index.html`; los tres que no cambiaron en esta ronda (types, export-engine, api) conservan los suyos del 📦1200 y los otros cuatro (store, router, app, component) los del `20260921-premium-v2-inspecciones`.

**Verificación.** El test nuevo `main/test-inspecciones-1201.js`: **44/44 checks + 20 mordidas** (20 muerden, 0 vacías; el 📦1202 los subió de 37/15 a 44/20). Mira el CSS REAL (parseándolo), monta el renderer REAL en jsdom y **revierte cada arreglo** para comprobar que el test se cae; el loop distingue "la mutación no aplicó" de "el test se cayó" (tres anclas estaban copiadas a ojo y se contaban como mordidas sin probar nada). Además, el test 889 (alcance de tokens) se **re-apuntó** (§7.3) a los tokens canónicos — sus dos checks y sus dos mordidas apuntaban al `#174ea6` y al `10px` viejos —: **41/41 checks + 22/22 mordidas**.

**Mirado en pantalla.** Preview local (puerto 8747) con el módulo real y datos de prueba, en **claro y oscuro** a **960 y 760 px**: header con chip y migas, bloques con marco, tira de 4 KPIs con la anatomía del shared, hero del programa, tabla de recientes con la barra de avance al lado, y los 4 formularios con sus bloques. **Sin desborde horizontal** en ninguna de las cinco pantallas (hub, programa, historial, detalle y los 4 formularios): `scrollWidth` = `clientWidth` en todas. En oscuro, la tarjeta del módulo mide **rgb(56,65,81)** — el MISMO `#384151` del shell (antes era #2d3748, o sea, dos oscuros distintos).

**Lo que encontró la pantalla y se corrigió (cinco cosas que el código no decía).** (1) La tabla de "Registros recientes" quedaba de 446 px y le **cortaba la columna ACCIONES**: ahora conserva un ancho legible (680 px), el bloque la deja scrollear y sus % de columna le dejan sitio a las acciones. (2) La grilla del hub **no podía encogerse** (`min-width: 0` apuntaba a `.kair-module-section`, una clase que el markup actual ya no usa) y la tabla empujaba el layout: desborde de 432 px a 760 px. (3) El shell pone **`min-width: 100px` a TODOS los `.kair-btn`** (`styles.css:3947`), así que el "Eliminar" de los formularios y las 5 acciones por fila del historial medían 100 px dentro de celdas de 45 px y se salían 41 px del panel: los botones chicos del módulo ya no heredan ese mínimo. (4) El chip del tipo en el historial armaba su color **en línea con el hex del dato**. (5) El bloque con marco del `buildCard` **devuelve el bloque**, no lo envuelve (el test lo medía mal).

**Batería global.** 233 tests, 229 en verde, 4 con fallos: **los mismos 4 rojos de siempre** — `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, `20261130-gh-dos-modulos` contra `20261116-contrafirma-nube`, sin relación con este paquete) y 3 falsos rojos del runner que cuentan las mordidas como checks rojos (`test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]). Los cuatro tests del módulo, en verde: `test-inspecciones-1200.js` **34/34 + 11 mordidas**, `test-inspecciones-1201.js` **46/46 + 22 mordidas** (el nuevo de esta ronda; el 📦1202 lo dejó en 46/46 + 22), `test-inspecciones-carpeta.js` **26/26** y `test-alcance-tokens-889.js` **41/41 + 22 mordidas** (re-apuntado a los tokens canónicos). **Cero regresiones.**

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión de Peligros → 4.2.4 → el hub, el programa anual, el historial, el detalle y un formulario, en los tres temas. (2) **El commit**: hecho — los cuatro paquetes (📦1200, 📦1201, 📦1202 y 📦1202bis) entraron juntos en el `6d2b0713` y se pushearon a `origin/Dev-Port`; el detalle está en la nota del 📦1202bis. (3) El **push a `Dev`**: `origin/Dev` quedó en `58c28bfb` y `Dev-Port` va 16 commits adelante — promoverlo es una orden aparte. (4) La **"P"** de la fila de encabezado "Contratistas y Proveedores" del Excel del cliente. (5) Las **carpetas vacías basura** en `C:\Proyectos de programación\SG-SST-E`. (6) El `--kair-muted` global (#748096, 3,98:1) sigue sin corregir: es un cambio de toda la app y espera su decisión. (7) El **"2."** del mensaje del owner del 15:23 sigue cortado y sin responder.
### 📦1202 · Inspecciones Sistemáticas: el hero y las tarjetas de indicador, iguales a los de Capacitaciones

**Lo que pidió el owner.** "quiero que ajustes la interfas visual del hero y las cards como la que te comparto de capacitaciones para que la interfas de inspecciones sistematicas este alienada a lo que venismo implementando. ya que actualmetne no estamos alienados con todo lo que venismo desarrrolando revisa a justa inspecciones las cards de insidcadore que tenemos junto con el hero" — con dos capturas: Capacitaciones como referencia e Inspecciones como está. La referencia no era una idea nueva: el **"card dentro de card"** ya estaba establecido en el repo (📦1117-1120: Recursos, Inducciones, Presupuesto, Panel de Control, Capacitaciones y Objetivos), y el hero del sistema también.

**Lo que se encontró (el módulo contra el módulo de referencia).** (1) El hero del hub era **PROPIO**: un gradiente azul con un donut y tres stats, más un override de `.kair-hero-card` del shared que lo ponía claro — el módulo se había fabrication su propio hero en vez de usar el del sistema. (2) Las tarjetas de indicador eran las **viejas** (`.kair-metric-card` con rótulo, valor y bajada), no la "card dentro de card" del sistema: la externa con el tono suave y el pie "Ver detalle →", la interna clara con rótulo, valor + chip, bajada y la curva.

**Lo que cambió.** (1) **El hero pasa al del sistema** (`.kmi-hero`): eyebrow, titular, mensaje y pie con la barra de progreso y el score ("67% CUMPLIMIENTO"); el gradiente propio, el donut y las stats se borran (y con ellos el override que le pisaba el hero del shared). (2) **El titular es el dato real del programa** ("El programa avanza: 24 de 36 meses cumplidos, 12 pendientes"), no un texto fijo, y el mensaje es el objetivo general del programa. (3) **Las cuatro tarjetas del hub y las cuatro del programa anual usan la misma "card dentro de card"**, con UNA sola implementación (`buildKpiStrip` en `inspeccion-templates.js`): rótulo, valor + chip de estado, bajada, curva y pie "Ver detalle →". (4) **Las curvas llevan datos reales**: las inspecciones por mes y su acumulado, y el % de meses cumplidos por mes y su acumulado; las series de porcentaje llevan **tope fijo 100** (si no, un 73% se lee como el tope del alto) y sin dato se dibuja la línea de puntos, nunca un invento. (5) **El pie "Ver detalle" lleva a SU dato**: en el hub, al historial o al programa; en el programa anual, a la tabla, que se resalta un instante. (6) **El hero y las cuatro tarjetas van en la MISMA línea visual**, como el home de Capacitaciones: el hero ocupa DOS columnas de la grilla (la fila es de seis: dos del hero y una de cada tarjeta) y las tarjetas entran en esa misma grilla con `display: contents`, así que el espacio entre ellas lo pone un solo gap y todas quedan a la misma altura que el hero. Cuando la ventana es angosta (1280 px o menos) el hero baja a su propia línea y las cuatro tarjetas quedan en una fila de cuatro; a 820 px o menos, dos por fila. (El `auto-fit` de Capacitaciones —220 px— está calibrado para SUS tres tarjetas: con cuatro, la última quedaba sola en la fila de abajo.) (7) **El programa anual también tiene curvas**: la función de la curva se mudó a las plantillas compartidas (la usan dos pantallas, así que es de las dos) y su indicador ahora es un entero, igual que el del hero — el mismo dato no puede verse como 66,7% en una pantalla y 67% en la de al lado. (8) La errata "Requieren gestion" → "Requieren gestión".

**Sellos.** Los 11 archivos del módulo suben a `?v=20261214-insp-1202` en `index.html` (para que la app no sirva el CSS viejo desde la caché) y el check de sellos del test se re-apuntó a esa ronda (§7.3).

**Verificación.** El test propio `main/test-inspecciones-1201.js`: **46/46 checks + 22 mordidas** (22 muerden, 0 vacías; el 📦1202 los subió de 44/20 a 46/22 con la fila del hero). Dos mordidas de la ronda anterior dejaron de morder y se re-apuntaron: la del chip (el hub reescribe el `className` de tres chips en runtime y el chip "revivía", así que el check ahora CUENTA un chip por tarjeta en vez de preguntar si existe alguno) y la de la anatomía vieja de la tira (el ancla cambió con el diseño nuevo). Además, el test del 📦1200 se **endureció**: su loop ahora distingue "la mutación no aplicó" de "el test se cayó" (una mordida vacía no puede pasar por buena — la del programa llevaba un ancla vieja y contaba como buena sin probar nada) y esa mordida se re-apuntó al markup nuevo: **34/34 + 11 mordidas**. El 889 y el de carpeta, en verde: **41/41 + 22** y **26/26**.

**Mirado en pantalla.** Preview local (puerto 8747) con el módulo real y datos de prueba, en **claro y oscuro**: el hero con su barra y su score, las cuatro tarjetas con chip, bajada, curva y pie, y el programa anual con sus cuatro tarjetas y su tabla. Y la fila del hub, medida: el hero y las cuatro tarjetas comparten el mismo `offsetTop` (misma línea), el hero mide el doble que una tarjeta, no hay desborde horizontal, y en oscuro la tarjeta interna mide **rgb(56,65,81)** (el mismo `#384151` del shell). Con el hero angosto, su titular y su objetivo general necesitaban **tres líneas**: con dos, el titular del programa quedaba cortado con "...". **Sin desborde horizontal** (`scrollWidth` = `clientWidth`). En oscuro, la tarjeta interna mide **rgb(56,65,81)**, el mismo `#384151` del shell. Medido: a 990 px de panel (el ancho real del panel del shell con el viewport en 1280 — el viewport NO es el panel) las tarjetas quedan de 221 px y el chip va en la misma línea que el valor; a 820 px el chip baja de línea, pero no se rompe nada.

**Batería global.** 233 tests, 229 en verde, 4 con fallos: **los mismos 4 rojos de siempre** — `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, `20261130-gh-dos-modulos` contra `20261116-contrafirma-nube`, sin relación con este paquete) y 3 falsos rojos del runner que cuentan las mordidas como checks rojos (`test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]). Los cuatro tests del módulo, en verde: `test-inspecciones-1200.js` **34/34 + 11 mordidas**, `test-inspecciones-1201.js` **46/46 + 22 mordidas**, `test-inspecciones-carpeta.js` **26/26** y `test-alcance-tokens-889.js` **41/41 + 22 mordidas**. **Cero regresiones.**

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión de Peligros → 4.2.4 → el hub (hero y tarjetas), el programa anual (las cuatro tarjetas con curva) y el historial. (2) **El commit**: hecho — los cuatro paquetes (📦1200, 📦1201, 📦1202 y 📦1202bis) entraron juntos en el `6d2b0713` y se pushearon a `origin/Dev-Port`; el detalle está en la nota del 📦1202bis. (3) El **push a `Dev`**: `origin/Dev` quedó en `58c28bfb` y `Dev-Port` va 16 commits adelante — promoverlo es una orden aparte. (4) La **"P"** de la fila de encabezado "Contratistas y Proveedores" del Excel del cliente. (5) Las **carpetas vacías basura** en `C:Proyectos de programaciónSG-SST-E`. (6) El `--kair-muted` global (#748096, 3,98:1) sigue sin corregir: es un cambio de toda la app y espera su decisión. (7) El **"2."** del mensaje del owner del 15:23 sigue cortado y sin responder.
### 📦1202bis · Inspecciones Sistemáticas: la fila del hub, 25% más baja

**Lo que pidió el owner.** "perfecto, asi me gusta, pero lograr reducir el alto debemos reducir texto del contenido del hero, para reducir el alto un 25%" — sobre la fila del hub (el hero y las cuatro tarjetas en la misma línea).

**Lo que encontró la medición (dos cosas que el código no decía).** (1) El CSS del módulo tenía una **llave de más** (un `}` huérfano, venía del 📦1201): el navegador parseaba el archivo como inválido y **descartaba la regla base `.kair-app .kmi-hero`** (padding, gap, flex) y todo lo que abría después — por eso el hero se veía sin aire. (2) Con esa regla muerta, el alto de la fila lo marcaba la **tarjeta** (243 px) y no el texto del hero: acortar el texto del hero, solo, no bajaba nada. El texto del hero ya estaba en una línea (el titular compacto del 📦1202); lo que sobraba era el objetivo general (dos líneas) y el aire de las tarjetas.

**Lo que cambió.** (1) **La fila del hub bajó de ~300 px a 205 px (-32%)**: el objetivo general del hero pasa a **una línea** en la fila (con "..."), y vuelve a dos cuando el hero baja a su propia línea (ventana angosta, 1280 px); el hero pierde margen, padding y gap, y su score del pie va con la línea más pegada. (2) **La tarjeta también se compactó** (es la que marcaba el alto de la fila): menos padding interno, menos aire en la curva y en el pie "Ver detalle", y un `min-height` menor (`clamp(184px,16vw,206px)`). (3) **La curva quedó más baja** (viewBox 28 en vez de 34): con las tarjetas angostas del hub la fila quedaba alta. (4) **El bug de la llave huérfana quedó cerrado**: el test propio ahora cuenta la profundidad de llaves del CSS y mira que las reglas clave estén en el nivel superior.

**Sellos.** Los 11 archivos del módulo suben a `?v=20261214-insp-1202b` en `index.html` y el check de sellos se re-apuntó a esa ronda (§7.3).

**Verificación.** El test propio `main/test-inspecciones-1201.js`: **48/48 checks + 23 mordidas** (23 muerden, 0 vacías): los dos checks nuevos (el balance de llaves y las reglas clave en el nivel superior) y su mordida (meter una `}` huérfana: el test tiene que caerse). Los otros tres del módulo, en verde: `test-inspecciones-1200.js` **34/34 + 11 mordidas**, `test-alcance-tokens-889.js` **41/41 + 22 mordidas** y `test-inspecciones-carpeta.js` **26/26**.

**Mirado en pantalla.** Preview local (puerto 8747) con el módulo real y datos de prueba, en **claro y oscuro**: la fila del hub medida con las medidas de la app del owner (hero de 573 px + cuatro tarjetas de 272 px, gap de 18 px) → **fila 205 px**, hero 205 y las cuatro tarjetas 205 (antes ~300). El titular del hero en una línea ("El programa avanza · 24/36 meses cumplidos"), el objetivo general en una línea con "...", la barra y el score (67% CUMPLIMIENTO) abajo, y las cuatro tarjetas con chip, bajada, curva y pie "Ver detalle →". En la ventana angosta (1280) el hero baja a su propia línea y el objetivo vuelve a dos líneas; las cuatro tarjetas quedan en una fila de cuatro. El programa anual, con las mismas tarjetas, queda en 205 px.

**Batería global.** 233 tests, 229 en verde, 4 con fallos: **los mismos 4 rojos de siempre** — `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, `20261130-gh-dos-modulos` contra `20261116-contrafirma-nube`, sin relación con este paquete) y 3 falsos rojos del runner que cuentan las mordidas como checks rojos (`test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]). Los cuatro tests del módulo, en verde: `test-inspecciones-1200.js` **34/34 + 11 mordidas**, `test-inspecciones-1201.js` **48/48 + 23 mordidas**, `test-inspecciones-carpeta.js` **26/26** y `test-alcance-tokens-889.js` **41/41 + 22 mordidas**. **Cero regresiones.**

**El commit y el push.** El código de las tres rondas quedó en el **`6d2b0713`** (19 archivos, +3242 / −1564), con los dos tests nuevos del módulo (`test-inspecciones-1200.js` y `test-inspecciones-1201.js`). Se **pusheó** a `origin/Dev-Port` (antes `76faec3a`) y quedó verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`6d2b0713`**. La anotación de esta nota viaja en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash). **La versión NO se bumpeó**: `package.json` sigue en `0.1.254`, porque el owner no pidió bump (§5.2) — el `CHANGELOG.md`, el `README.md` y el `release-notes.md` se actualizan con la release, no con este commit.

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión de Peligros → 4.2.4 → el hub (hero y tarjetas) y el programa anual. (2) **El commit y el push**: hechos — el código quedó en el `6d2b0713` (19 archivos, +3242 / −1564) y los dos commits se pushearon a `origin/Dev-Port` (remoto medido con `git ls-remote`). (3) El **push a `Dev`**: `origin/Dev` quedó en `58c28bfb` y `Dev-Port` va 16 commits adelante — promoverlo es una orden aparte. (4) La **"P"** de la fila de encabezado "Contratistas y Proveedores" del Excel del cliente. (5) Las **carpetas vacías basura** en `C:\Proyectos de programación\SG-SST-E`. (6) El `--kair-muted` global (#748096, 3,98:1) sigue sin corregir: es un cambio de toda la app y espera su decisión. (7) El **"2."** del mensaje del owner del 15:23 sigue cortado y sin responder.
### 📦1203 · Selección: los botones con el patrón de los filtros

**Lo que pidió el owner.** "ok, quiero que me ayudes a corregir est aspecto visual que tenemos en la los 3 punticos ya que si lo aprecias en la imagen no esta alienado con la estructura visual que tenemos implementado como en los filtros, y esto rompe toda coherenciavisual, algo similar pasa con los botones de tabla y tablero estam como resaltados en gris no siguen el patron de colores azul y blanco que ya tenemos en filtros como se aprecia en la imagen, revisa y ajusta para corregir"

**Lo que encontró la medición.** (1) Los items del menú de 3 puntos y los botones "Tabla"/"Tablero" salían con el **cromado del navegador**: fondo `rgb(240,240,240)` y **borde negro de 2 px** (medido con `getComputedStyle`, no a ojo). (2) La causa raíz **no estaba en el módulo**: `styles.css` **no tiene un reset global de `<button>`**, así que todo botón que no declara `background` ni `border` conserva el marco gris del sistema. (3) El patrón correcto ya estaba en el propio módulo: los filtros (`.selg-dd__option`) son blancos, con texto `--kair-text` y hover azul suave; y el segmentado del shell (`.kair-seg__b`) pone el activo en `--kair-blue-soft` con `--kair-blue-text`.

**Lo que cambió.** (1) **Cuatro botones resetean el marco** (`appearance: none; background: transparent; border: none`): `.selg-seg__btn` (Tabla/Tablero), `.selg-menu button` (los items del menú de la fila), `.selg-rowmenu` (los "3 puntitos") y `.selg-search__x` (la X del buscador). (2) **El segmentado** ahora es una pista blanca (`var(--kair-card)`) con borde `var(--kair-line)` y el activo es **azul suave con texto azul** (antes: `var(--kair-card)` con sombra, y el inactivo con el marco del navegador). (3) **Los items del menú de la fila** son una copia de los filtros: `13px/500/--kair-text`, alineados a la izquierda, hover `var(--kair-blue-soft)`, y la acción destructiva conserva su rojo (`--kair-red-text`, hover `--kair-red-soft`). (4) **La sombra del menú** (`--selg-pop`) se mudó al bloque `:root` del módulo, porque el menú de la fila se pinta en `<body>` (fuera de `.selg-wrap`) y no la heredaba de `.selg-dd`. (5) El `.selg-menu` es blanco con borde de línea y sus items se separan con `gap: 2px`. Nada de colores literales: todo va por tokens, así que el tema oscuro sale solo.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261216-sel1203`. La convención del módulo es que **compartan un mismo sello**, así que también suben el del `index.js` (que solo cambió en la línea del `fetch` del HTML de la vista) y el de ese fetch. Con solo subir el del CSS, tres tests de la vista se ponían rojos (`test-seleccion-psico-1174.js`, `test-gestion-humana-vistas-cards-v2.js`, `test-gestion-humana-seguimiento-seleccion.js`): el sello es una convención del módulo, no un detalle del archivo que cambió.

**Verificación.** El test propio `main/test-gestion-humana-seleccion-visual-1203.js`: **23/23 checks + 18 mordidas** (18 muerden, 0 vacías). Los checks cubren el reset de los cuatro botones, la paridad de los items del menú con los filtros, el hover azul, el rojo de la acción destructiva, la sombra en el `:root`, el balance de llaves, que el módulo **no** resetea los `<button>` de toda la app y que `styles.css` sigue sin reset global (la causa raíz). Las mordidas revierten cada arreglo (y una llave huérfana) y el test se cae en las 18.

**Mirado en pantalla.** Preview local (puerto 8747) con el módulo real y datos de prueba, en **claro y oscuro**: el "antes" (con el CSS de HEAD) muestra los botones "Tabla"/"Tablero" con marco gris y borde negro, la X del buscador como botón gris y los items del menú como cajas grises con borde negro; el "despues" los muestra limpios, con el activo en azul suave y los items blancos, alineados y con "Dar de baja" en rojo. Medido con `getComputedStyle`: el activo pasó de `rgb(255,255,255)` con borde `2px rgb(0,0,0)` a `rgb(234,241,251)` con borde `0px`, y los items del menú de `rgb(240,240,240)` con borde negro de 2 px a transparentes con texto `rgb(20,33,61)`. En **oscuro** los tokens cambian solos (activo `#1e3a5f`, texto `#7db9ff`).

**Batería global.** 234 tests, 230 en verde, 4 con fallos: **los mismos 4 rojos de siempre** — `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, `20261130-gh-dos-modulos` contra `20261116-contrafirma-nube`, sin relación con este paquete) y 3 falsos rojos del runner que cuentan las mordidas como checks rojos (`test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]). Los cuatro tests de la vista, en verde: `test-gestion-humana-seleccion-visual-1203.js` **23/23 + 18 mordidas**, `test-seleccion-psico-1174.js` **62/62**, `test-gestion-humana-vistas-cards-v2.js` **30/30** y `test-gestion-humana-seguimiento-seleccion.js` **332/332 + 44 mordidas**.

**El commit y el push.** El código de las siete rondas (📦 1203 a 📦 1209) quedó en el **`9e3ba21b`** (16 archivos, +4027 / −69), con los siete tests nuevos del módulo (test-gestion-humana-seleccion-{visual-1203, desplegable-1204, archivo-1205, excel-1206, periodo-1207, scroll-1208, filas-1209}.js). Se **pusheó** a `origin/Dev-Port` (antes `d2b328aa`) y quedó verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`9e3ba21b`**. La anotación de esta nota viaja en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión Humana → Seguimiento → Selección: el segmentado Tabla/Tablero, el menú de 3 puntos de una fila y la X del buscador. (2) **El commit**: hecho — las siete rondas (📦 1203 a 📦 1209) entraron juntas en el `9e3ba21b` y se pushearon a `origin/Dev-Port` (remoto medido con `git ls-remote`: `9e3ba21b`). (3) **El mismo hueco en otras 18 vistas** (auditoría por `<button>` sin `background` ni `border`, con las hojas globales): `gestion-integral/objetivos-sst`, `gestion-integral/plan-trabajo`, `gestion-integral/rendicion-cuentas`, `recursos/comite-convivencia`, `recursos/copasst`, `gestion-salud/investigacion-accidentes`, `gestion-salud/restricciones-medicas`, `gestion-salud/evaluaciones-medicas`, `gestion-peligros/mantenimiento`, `verificacion/auditoria-anual`, entre otras. **No se tocaron** (§10): quedan para cuando el owner las pida.
### 📦1204 · Selección: el desplegable del modal que se ponía del ancho de la pantalla

**Lo que pidió el owner.** "como estoy haciendo pruebas me encuentro con este error que te muestro. por favor corrigelo" (con la captura del modal "Dar de baja" y el desplegable del motivo abierto).

**Lo que encontró la medición.** (1) El desplegable salía como una caja blanca **del ancho de la pantalla**: tapaba el modal y se iba de la ventana. (2) La causa NO era el CSS del menú: era **dónde lo medía**. El código, cuando el menú no cabe en su scroller (el cuerpo del modal, que tiene `overflow-y: auto`), lo **suelta** (`position: fixed`) para que el scroll no lo recorte; pero su CSS dice `min-width: 100%`, y un `position: fixed` mide su "100%" contra la **ventana**, no contra el campo. Como el `min-width` le gana al `max-width`, el tope de 280 px no hacia nada: medido, el menú quedó en **1280 px en una ventana de 1280**, cuando el campo mide **362 px**. (3) El calendario nunca dio este síntoma: su menú tiene ancho propio (272 px), sin ningún "100%" que medir.

**Lo que cambió.** (1) En la rama "suelto" de `_abrirSelg`, el menú **fija su ancho**: `min-width: 0`, `width` con el ancho que ya tenía (medido con el menú en su sitio) y `max-width: none`. (2) `_resetMenuPosSelg` **limpia también los estilos inline de ancho**, para que la apertura siguiente no se lleve el de la anterior. Nada más: el camino normal (cuando el menú cabe y se queda `absolute` dentro de su scroller) queda como estaba, y el menú del calendario tampoco se toca.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261216-sel1204`: la convención del módulo es que compartan un mismo sello.

**Verificación.** El test propio `main/test-gestion-humana-seleccion-desplegable-1204.js`: **15/15 checks + 6 mordidas** (6 muerden, 0 vacías). El test **monta el módulo real en jsdom**, simula la geometría del modal y llama a la **lógica real** de posicionar el menú: comprueba que cuando no cabe se suelta pero conserva su ancho, que cuando cabe no cambia de camino, y que al cerrar se limpian los estilos inline. Sus mordidas revierten el arreglo (y el sello) y el test se cae en las 6. Además, el test del 📦1203 (`main/test-gestion-humana-seleccion-visual-1203.js`: **23/23 + 18 mordidas**) quedó con el check de sellos re-apuntado a esta ronda (§7.3).

**Mirado en pantalla.** Preview local (puerto 8747) con el CSS real y el markup del modal: el "antes" reproduce la captura del owner (el menú como caja blanca del ancho de la pantalla, tapando el modal); el "despues" lo muestra con el ancho del campo (362 px), dentro de la pantalla y sin tapar los botones del modal. Medido con `getComputedStyle`/`offsetWidth`: **absolute 362 px → suelto 1280 px → suelto con el arreglo 362 px**.

**Batería global.** 235 tests, 231 en verde, 4 con fallos: **los mismos 4 rojos de siempre** — `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, `20261130-gh-dos-modulos` contra `20261116-contrafirma-nube`, sin relación con este paquete) y 3 falsos rojos del runner que cuentan las mordidas como checks rojos (`test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]). Los cinco tests de la vista, en verde: `test-gestion-humana-seleccion-visual-1203.js` **23/23 + 18 mordidas**, `test-gestion-humana-seleccion-desplegable-1204.js` **15/15 + 6 mordidas**, `test-seleccion-psico-1174.js` **62/62**, `test-gestion-humana-vistas-cards-v2.js` **30/30** y `test-gestion-humana-seguimiento-seleccion.js` **332/332 + 44 mordidas**.

**El commit y el push.** El código de las siete rondas (📦 1203 a 📦 1209) quedó en el **`9e3ba21b`** (16 archivos, +4027 / −69), con los siete tests nuevos del módulo (test-gestion-humana-seleccion-{visual-1203, desplegable-1204, archivo-1205, excel-1206, periodo-1207, scroll-1208, filas-1209}.js). Se **pusheó** a `origin/Dev-Port` (antes `d2b328aa`) y quedó verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`9e3ba21b`**. La anotación de esta nota viaja en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión Humana → Selección y Contratación → Selección → el modal "Dar de baja" → abrir el desplegable del motivo (y el de los demás modales de la vista: Registrar avance, Editar, Resultado de pruebas). (2) **El commit**: hecho — las siete rondas (📦 1203 a 📦 1209) entraron juntas en el `9e3ba21b` y se pushearon a `origin/Dev-Port` (remoto medido con `git ls-remote`: `9e3ba21b`). (3) **El mismo "100%" que mide contra la ventana**: el resto de menú propios de la app que se sueltan de su scroller; no se tocaron (§10).
### 📦1205 · Selección: el botón de "Seleccionar archivo" con el patrón del módulo

**Lo que pidió el owner.** "tambien veo que tenemos este modal para importar datos de CSV el boton de seleccionar no cumple la estructura de lo que estamos construyendo, pasa como el arregla anterior que hicimienos de los colores y estructura en los botones de los 3 puntos" (con la captura del modal "Importar CSV de la hoja mensual").

**Lo que encontró la medición.** (1) El botón "Seleccionar archivo" salía **gris, con borde negro y con la tipografía Arial del sistema**: medido, `rgb(240,240,240)`, borde `2px rgb(0,0,0)`, radio 0 y alto 21 px. (2) La causa: el `<input type="file" id="selg-imp-archivo">` del modal **no tenía clase**, así que su botón lo pintaba el **sistema operativo** (el `input[type=file]` pinta su botón con el chrome del sistema, que es distinto del de los `<button>`). (3) El patrón correcto ya estaba en el propio módulo: el botón fantasma (`.selg-btn--ghost`) es blanco, con borde `--kair-line` y texto `--kair-text-2`, y su hover pone el borde azul.

**Lo que cambió.** (1) El input del modal de importación toma la clase `selg-file`. (2) Su botón se pinta con `::file-selector-button` con el **mismo patrón del botón fantasma del módulo**: `appearance: none`, fondo `var(--kair-card)`, borde `1px solid var(--kair-line)`, texto `var(--kair-text-2)`, radio `var(--kair-radius-control)` y la tipografía de la app (`font-family: inherit`), con hover azul (`--kair-blue-soft` + `--kair-blue-text`). El input **sigue siendo nativo**: es el que abre el diálogo de archivos del sistema, y no se toca la lógica del importador. Nada de colores literales, así que el tema oscuro sale solo.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261216-sel1205`.

**Verificación.** El test propio `main/test-gestion-humana-seleccion-archivo-1205.js`: **12/12 checks + 6 mordidas** (6 muerden, 0 vacías): el input conserva la clase y sigue siendo nativo y visible, el botón declara `appearance`/`background`/`border`/tipografía y el hover azul, el CSS no usa colores literales y las llaves siguen balanceadas. Sus mordidas revierten cada arreglo (y el sello) y el test se cae en las 6.

**Mirado en pantalla.** Preview local (puerto 8747) con el CSS real y el mismo input con y sin la clase, lado a lado: sin clase `rgb(240,240,240)` con borde `2px rgb(0,0,0)`, Arial y alto 21 px; con clase `rgb(255,255,255)` con borde `1px rgb(232,235,238)`, DM Sans, radio 12 px y alto 34 px.

**Batería global.** 236 tests, 232 en verde, 4 con fallos: **los mismos 4 rojos de siempre** — `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, `20261130-gh-dos-modulos` contra `20261116-contrafirma-nube`, sin relación con este paquete) y 3 falsos rojos del runner que cuentan las mordidas como checks rojos (`test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]). Los tests de la vista, en verde: `test-gestion-humana-seleccion-archivo-1205.js` **12/12 + 6 mordidas**, `test-gestion-humana-seleccion-desplegable-1204.js` **15/15 + 6 mordidas**, `test-gestion-humana-seleccion-visual-1203.js` **23/23 + 18 mordidas**, `test-seleccion-psico-1174.js` **62/62**, `test-gestion-humana-vistas-cards-v2.js` **30/30** y `test-gestion-humana-seguimiento-seleccion.js` **332/332 + 44 mordidas**.

**El commit y el push.** El código de las siete rondas (📦 1203 a 📦 1209) quedó en el **`9e3ba21b`** (16 archivos, +4027 / −69), con los siete tests nuevos del módulo (test-gestion-humana-seleccion-{visual-1203, desplegable-1204, archivo-1205, excel-1206, periodo-1207, scroll-1208, filas-1209}.js). Se **pusheó** a `origin/Dev-Port` (antes `d2b328aa`) y quedó verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`9e3ba21b`**. La anotación de esta nota viaja en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión Humana → Selección → Importar CSV → el botón "Seleccionar archivo". (2) **El commit**: hecho — las siete rondas (📦 1203 a 📦 1209) entraron juntas en el `9e3ba21b` y se pushearon a `origin/Dev-Port` (remoto medido con `git ls-remote`: `9e3ba21b`). (3) **El mismo input de archivo sin estilo en Comunicación** (`modules/gestion-humana/comunicacion/index.js`, `#cm-preview-files`): saldría con el mismo chrome del sistema; **no se tocó** (§10), queda para cuando el owner lo pida. (4) La **"P"** de la fila de encabezado "Contratistas y Proveedores" del Excel del cliente y las **carpetas vacías basura**, de la cola anterior.
### 📦 1206 · Selección: el importador de la hoja mensual también lee Excel

**Lo que pidió el owner.** "perfecto, el archivo no solo es CSV, es xlxs" y después mandó su archivo real ("PROCESO DE SELECCION (7).xlsx"): "este es el archivo que estoy tratando de cargar para que se visualice la información en la tabla".

**Lo que encontró la medición.** (1) El importador era **solo de texto CSV**: el input aceptaba `.csv` y el puente parseaba el texto. (2) Al convertir el Excel del cliente y pasarlo por el importador de verdad: **0 filas detectadas y 120 avisos "Fecha de inicio inválida"**. La causa NO era el formato del archivo: la columna de la fecha del cliente se llama **"FECHA INICIO TRAMITE"** y `CLAVES_CSV` solo conocía "fechainicio" (el encabezado del Apéndice A). Una columna no reconocida **omite la fila y avisa**: el síntoma es "no entra nada". (3) El archivo trae **tres hojas, una por mes** (OCTUBRE, NOVIEMBRE, DICIEMBRE) y formatos de celda que el CSV no tiene (`dd/mm/yyyy h:mm`, `d/m/yyyy`, `dd-mm-yyyy`, `d-m`). (4) En Electron 37 el renderer **ya no tiene la ruta** del archivo (`File.path` se fue): el Excel viaja como bytes.

**Lo que cambió.** (1) **El importador no cambia**: el Excel se convierte en el proceso principal (con la librería `xlsx` que el repo ya traía) al **mismo texto CSV** que el importador ya sabía leer, y ese texto se pone en el área de texto del modal para que la persona lo revise antes de importar. (2) La **única** toca del importador es una alias más en `CLAVES_CSV` (`fechainiciotramite`), sin la cual se omiten todas las filas. (3) La conversión elige las hojas **por sus encabezados** (no por la posición), se toma **todas** las hojas del seguimiento y empareja las columnas por **nombre**. (4) La fecha se lee del **formato de celda** y del serial (`SSF.parse_date_code`, sin huso horario): sale en `dd/mm/aaaa`, y la columna ESTADO en `dd-mm` (que es lo que el importador espera). (5) El input acepta `.csv`, `.xlsx` y `.xls`; el botón del toolbar pasa de "Importar CSV" a "Importar hoja" y el modal a "Importar la hoja mensual".

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261216-sel1206`: la convención del módulo es que compartan un mismo sello.

**Verificación.** El test propio `main/test-gestion-humana-seleccion-excel-1206.js`: **51/51 checks + 11 mordidas** (11 muerden, 0 vacías). El fixture es una **copia de la forma del archivo del cliente** (tres hojas mensuales, el encabezado real "FECHA INICIO TRAMITE", los formatos de celda reales, una fila sin fecha y una sin cédula) y el test convierte un `.xlsx` de verdad, lo pasa por el importador y comprueba que las filas se detectan, que el valor con ";" llega entero a la observación y que la fila de diciembre queda en su periodo. Sus mordidas revierten cada arreglo (incluida la alias del encabezado) y el test se cae en las 11. Con el **archivo real** del owner: 226 filas en el texto, **196 aspirantes en la tabla** (2026-09: 111, 2026-11: 76, 2026-12: 9); las 30 que no entraron tienen datos incompletos en la hoja (22 sin fecha de inicio, 7 sin cédula, 1 cédula repetida) y el importador las avisa.



**El tropiezo del round (y por qué salió a tiempo).** El conversor de Excel necesitaba "un campo de CSV" y se le puso `_csvCampo`... que **ya existía** en el puente (el del exportador, línea ~1026). Como las dos son declaraciones de función, se izan y **gana la última**: el exportador pasó a usar la regla del conversor (entrecomillaba los valores con coma y con espacios al borde) **sin que nadie lo notara**. Salió al revisar los nombres del archivo (los que se declaran más de una vez), no por una falla. El conversor ahora usa `_csvCampoExcel` y el exportador conserva el suyo (trampa 440).
**Mirado en pantalla.** Preview local (puerto 8747) con el CSS real de la app y el markup nuevo del modal: el titulo "Importar la hoja mensual", el subtitulo "Archivo CSV o Excel (.xlsx), o pega el rango copiado" (una sola linea, 18 px), el boton "Importar hoja" en el toolbar (105 px, el mismo ancho que "Importar CSV") y el input de archivo con el patron del 📦1205 (blanco, borde de linea `rgb(232,235,238)`, la tipografia de la app). Medido: el modal mide 860 px y va de 210 a 1070 en una ventana de 1280, **sin desborde**.
**El commit y el push.** El código de las siete rondas (📦 1203 a 📦 1209) quedó en el **`9e3ba21b`** (16 archivos, +4027 / −69), con los siete tests nuevos del módulo (test-gestion-humana-seleccion-{visual-1203, desplegable-1204, archivo-1205, excel-1206, periodo-1207, scroll-1208, filas-1209}.js). Se **pusheó** a `origin/Dev-Port` (antes `d2b328aa`) y quedó verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`9e3ba21b`**. La anotación de esta nota viaja en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión Humana → Selección → "Importar hoja" → elegir el `.xlsx` del cliente → "Previsualizar" (deben salir ~196 filas y las 3 hojas). (2) **El commit**: hecho — las siete rondas (📦 1203 a 📦 1209) entraron juntas en el `9e3ba21b` y se pushearon a `origin/Dev-Port` (remoto medido con `git ls-remote`: `9e3ba21b`). (3) **El ruido de los avisos**: en las hojas de octubre y noviembre la columna ESTADO trae el texto "EN TRAMITE" y en algunas filas la de APTO trae un serial de Excel: el importador avisa por fila e importa la fila igual (145 + 9 avisos); no se tocó porque arreglarlo sería inventar el significado de esas columnas. (4) Lo que quedó de la cola anterior: la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas.

### 📦 1207 · Selección: el mes del proceso lo da la pestaña del archivo

**Lo que pidió el owner.** Mandó el archivo real ("PROCESO DE SELECCION (7).xlsx") y una captura de la tabla ya importada: "actualmente asi se muestra la tabla pero en el archivo se tienen 25 procesos si contamos la cantidad en la columna de nombre aspirante". Preguntado por la fuente del mes, respondió: **"El mes lo da la pestaña del archivo"**.

**Lo que encontró la medición.** (1) El mes de un proceso salía **siempre de la fecha de inicio** de la fila (`fecha_inicio.substring(0,7)`), en el main y en la vista. (2) En la hoja DICIEMBRE del archivo real hay 25 filas con nombre: 10 con fecha 01/12/2026 (9 con cédula), 7 con fecha 23/11/2026 (caían en noviembre) y 8 **sin fecha de inicio** (el importador las omitía). (3) El archivo trae **una hoja por mes** (OCTUBRE, NOVIEMBRE, DICIEMBRE) y la convención del módulo ya decía "importa la pestaña mensual": el diseño pensaba "una pestaña = un mes" pero **nunca lo usó** (el renderer ni siquiera mandaba el año de la pestaña).

**Lo que cambió.** (1) **La columna `periodo`** en `sel_aspirantes` ("YYYY-MM"), con su `ALTER` en `MIGRATIONS_SQL` (la base real del owner ya tiene la tabla). (2) El conversor de Excel escribe **la columna `PERIODO`** con el mes de cada hoja: el nombre de la pestaña da el mes ("OCTUBRE" → 10, "DIC" → 12) y el año sale de las fechas de esa hoja (si no trae ninguna, del año del archivo). (3) El importador usa el `PERIODO` **por encima** del mes de la fecha, y **deja entrar la fila sin fecha de inicio** (con un aviso, la fecha vacía): la fecha sigue siendo el dato de la persona. (4) **El respaldo**: sin `PERIODO` (el texto pegado a mano) el periodo es el mes de la fecha de inicio, así las filas ya importadas no se mueven solas. (5) El main (`_periodoDeAspirante`, `_periodosDisponibles`, `_periodoPorDefecto`, `_kpis`, `_filtrar`) y la vista (`_periodoDe`, `_visibles`, la serie del KPI) usan **el mismo periodo**; la previsualización del import muestra la columna "Periodo". (6) Al reimportar, la fila que ya existe **pasa al mes de su pestaña**.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261216-sel1207`.

**Verificación.** El test propio `main/test-gestion-humana-seleccion-periodo-1207.js`: **44/44 checks + 10 mordidas** (10 muerden, 0 vacías). Sus mordidas revierten cada arreglo (el conversor sin la columna `PERIODO`, la pestaña sin mes, el importador que vuelve a omitir la fila sin fecha, el año del estado que sale de la fecha, el main que ignora el periodo, la vista que filtra por la fecha, la serie del KPI, la base sin la columna y el sello viejo) y el test se cae en las 10. Los checks del 📦1206 que cambiaron de significado se re-apuntaron (§7.3): la fila de la pestaña DICIEMBRE ahora queda en **2026-12** con su fecha 2026-11-23 intacta. Con el **archivo real** del owner: 226 filas en el texto → **215 aspirantes** (2026-10: 119, 2026-11: 75, 2026-12: 21). La reimportación **actualiza** (0 creados, 215 actualizados): no duplica.

**Lo que el owner tiene que saber.** En la pestaña DICIEMBRE hay **25 nombres** y entran **21**: los otros 4 tienen datos incompletos en el archivo del cliente (TOVAR URIBE MELODY, OVIEDO RAMIRO y Maria Fernanda Aníbal Acuña **sin cédula**; CHARRIS SALTARIN CAMILO ANDRES con una **cédula repetida** de la hoja de octubre). Sin cédula no hay forma de identificar a la persona (la cédula es la llave del registro) y una cédula repetida sería el mismo registro dos veces: el importador lo avisa y no lo inventa.

**Mirado en pantalla.** Preview local (puerto 8747) con el CSS real de la app: (1) el modal de importación muestra la columna **Periodo** (Diciembre 2026, Octubre 2026…) y la fila **sin fecha de inicio entra** con la fecha vacía y su aviso; (2) el filtro de período de la tabla trae "Diciembre 2026" con las opciones Todos los periodos / Diciembre 2026 / Noviembre 2026 / Octubre 2026 (los tres meses del archivo) y la columna INICIO de la fila sin fecha muestra "—". Medido: el modal mide 860 px y la tabla de previsualización 800 px con sus 8 columnas, **sin desborde horizontal** (scrollWidth 800 = clientWidth 800).

**Batería global.** 238 tests, 234 en verde, 4 con fallos: **los mismos 4 rojos de siempre** — `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, `20261130-gh-dos-modulos` contra `20261116-contrafirma-nube`, sin relación con este paquete) y 3 falsos rojos del runner que cuentan las mordidas como checks rojos (`test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]). Los tests de la vista, en verde: `test-gestion-humana-seleccion-periodo-1207.js` **44/44**, `test-gestion-humana-seleccion-excel-1206.js` **51/51**, `test-gestion-humana-seleccion-visual-1203.js` **23/23**, `test-gestion-humana-seleccion-desplegable-1204.js` **15/15**, `test-gestion-humana-seleccion-archivo-1205.js` **12/12** y `test-gestion-humana-seguimiento-seleccion.js` **333/333**.

**El commit y el push.** El código de las siete rondas (📦 1203 a 📦 1209) quedó en el **`9e3ba21b`** (16 archivos, +4027 / −69), con los siete tests nuevos del módulo (test-gestion-humana-seleccion-{visual-1203, desplegable-1204, archivo-1205, excel-1206, periodo-1207, scroll-1208, filas-1209}.js). Se **pusheó** a `origin/Dev-Port` (antes `d2b328aa`) y quedó verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`9e3ba21b`**. La anotación de esta nota viaja en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión Humana → Selección → "Importar hoja" → el `.xlsx` del cliente → "Previsualizar" (deben salir 215 filas y la columna "Periodo" con Octubre / Noviembre / Diciembre) → "Importar" (y en la tabla, el filtro de período debe mostrar Octubre, Noviembre y Diciembre 2026). (2) **El commit**: hecho — las siete rondas (📦 1203 a 📦 1209) entraron juntas en el `9e3ba21b` y se pushearon a `origin/Dev-Port` (remoto medido con `git ls-remote`: `9e3ba21b`). (3) **La cola del archivo del cliente**: las 4 filas de DICIEMBRE que no entran (sin cédula o con cédula repetida) las tiene que arreglar el cliente en la hoja. (4) Lo que quedó de la cola anterior: la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas.

### 📦 1208 · Selección: la tabla se desplaza (y el módulo también)

**Lo que pidió el owner.** Mandó una captura de la tabla de Selección y pidió: "ok ahora quiero que podamos tener dezplasamiento en la tabla ya que tengo muchos datos casi 76 segun la card y no puedo verlos todos, puedes ayudarme".

**Lo que encontró la medición.** (1) La vista de Selección era el **único módulo de Gestión Humana sin wrapper de scroll propio**: Contratación (📦756), Documentos (📦770) y Carpetas ya lo tienen, y el shell los monta dentro de `.gh-content`, que tiene `overflow: hidden` — o sea, los **corta**. (2) La tabla no tenía tope de altura: las filas de abajo empujaban el pie con el conteo y la paginación **fuera de la pantalla** (el owner no tenía forma de llegar a la página 2 ni de ver cuántas filas había). (3) La cabecera no iba pegada: al desplazar había que volver a buscarla.

**Lo que cambió.** (1) `.selg-wrap` pasó a ser **el wrapper de scroll del módulo** (`height:100%` + `min-height:0` + `box-sizing:border-box` + `overflow-y:auto` + `overflow-x:hidden`, con el scrollbar con el estilo de la app). (2) `.selg-tablewrap` ahora **scrollea por dentro**: `max-height: clamp(320px, calc(100vh - 500px), 720px)`, `overflow-y:auto` y `scrollbar-gutter: stable` (para que la tabla no se encoge cada vez que aparece el scrollbar). (3) La cabecera queda **pegada** al desplazar (`position: sticky; top: 0`) con fondo opaco (`var(--kair-canvas)`). (4) El pie (conteo + paginación) vive **fuera del scroll**: se sigue viendo sin desplazar nada. (5) El scroll horizontal sigue siendo SOLO de la tabla (`overflow-x:auto` + `min-width:1040px`): el scroll X de la página es un defecto.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261216-sel1208`.

**Verificación.** El test propio `main/test-gestion-humana-seleccion-scroll-1208.js`: **26/26 checks + 12 mordidas** (12 muerden, 0 vacías). Sus mordidas revierten cada arreglo (el wrapper que deja de scrollear, el wrapper sin `height:100%`, la tabla sin tope, la tabla que no scrollea, la cabecera que no se pega, la cabecera transparente, el shell que deja de cortar, la paginación metida dentro del scroll en el HTML y en el renderer, el sello viejo y los dos comentarios que explican el arreglo) y el test se cae en las 12. Los tests de la vista, en verde: `test-gestion-humana-seleccion-scroll-1208.js` **26/26**, `test-gestion-humana-seleccion-periodo-1207.js` **44/44**, `test-gestion-humana-seleccion-excel-1206.js` **51/51**, `test-gestion-humana-seleccion-visual-1203.js` **23/23**, `test-gestion-humana-seleccion-desplegable-1204.js` **15/15** y `test-gestion-humana-seleccion-archivo-1205.js` **12/12**.

**Mirado en pantalla.** Preview local (puerto 8747) con el CSS real de la app: `.selg-wrap` midió clientH 521 / scrollH 845 (scrollea en vertical) y `.selg-tablewrap` clientH 308 / scrollH 2634 con `scrollbar-gutter: stable`; al desplazar 600 px dentro de la tabla, **la cabecera siguió pegada arriba** (el `th` quedó en el mismo pixel: 439 antes y después).

**Batería global.** 239 tests (uno más que antes: el test nuevo del 📦1208), 234 en verde, 5 con fallos: **los 4 de siempre** — `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, `20261130-gh-dos-modulos` contra `20261116-contrafirma-nube`, sin relación con este paquete) y 3 falsos rojos del runner que cuentan las mordidas como checks rojos (`test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]) — más un quinto que salió rojo **por carga**: `test-gestion-humana-seguimiento-seleccion.js` [333/333] (el runner lo marcó FALLA aunque el test imprime 333/333; **corrido solo da 333/333 + 44 mordidas, 44 muerden y sale en verde**: es el test más pesado de la suite —se demora 2 minutos— y dentro de la batería se cruzó con el resto).

**El commit y el push.** El código de las siete rondas (📦 1203 a 📦 1209) quedó en el **`9e3ba21b`** (16 archivos, +4027 / −69), con los siete tests nuevos del módulo (test-gestion-humana-seleccion-{visual-1203, desplegable-1204, archivo-1205, excel-1206, periodo-1207, scroll-1208, filas-1209}.js). Se **pusheó** a `origin/Dev-Port` (antes `d2b328aa`) y quedó verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`9e3ba21b`**. La anotación de esta nota viaja en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión Humana → Selección → la tabla se desplaza sola, la cabecera queda pegada y el pie con el conteo y los botones de página se ven sin mover nada. (2) **El commit**: hecho — las siete rondas (📦 1203 a 📦 1209) entraron juntas en el `9e3ba21b` y se pushearon a `origin/Dev-Port` (remoto medido con `git ls-remote`: `9e3ba21b`). (3) Lo que quedó de la cola anterior: la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas.

### 📦 1209 · Selección: 8 filas exactas y sin barra externa

**Lo que pidió el owner.** Mandó una captura de la tabla y pidió dos cosas: "la barra de dezplazamiento externa que emcpeza desde la card del indicador no la quiero, solo deja la barra de dezplazamiento que tenemos en la tabla" y "tambien veo que la tabla muestra 9 lineas o filas, haz que muestre 8 lineas con infirmación para que se pueda visualziar siempre la fila con información de abajo".

**Lo que encontró la medición.** (1) El wrapper del módulo (`.selg-wrap`) tenía su propia barra de scroll: era la que "empezaba desde la card del indicador". (2) **Los tres estados vacíos (`selg-vacio`, `selg-sinresultados`, `selg-error`) ocupaban 168 px de pantalla aunque estuvieran ocultos**: su clase tiene `display: flex` y la regla `[hidden] { display: none }` del navegador es de la cascada de usuario, así que la regla del autor le gana y los "ocultos" seguieron empujando el pie fuera de vista. (3) La celda del celular repetía la clase `.selg-contact` del expediente (que le ponía `flex-wrap: wrap` y un `margin-top`): se partía en tres líneas y la fila medía 103 px en vez de 51. (4) Con 9 filas de 74 a 103 px, el pie con el conteo y la paginación no cabía en la pantalla del owner.

**Lo que cambió.** (1) `.selg-wrap` es ahora **una columna flex** (`display:flex; flex-direction:column`) y su barra **no se ve** (`scrollbar-width:none` + `::-webkit-scrollbar{display:none}`): el módulo se desplaza con la rueda pero la única barra es la de la tabla. (2) `.selg-panel` es una columna flex (`flex:1 1 auto` + `min-height:0`) y **`.selg-panel[hidden] { display:none }`** (el `hidden` tiene que ganarle al `display:flex`, si no el panel del tablero se ve al lado de la tabla). (3) `.selg-foot` tiene `flex: 0 0 auto`: el conteo y la paginación **no se encogen nunca**. (4) La tabla tiene tope de **8 filas exactas**: `--selg-fila-h: 51px`, `--selg-cab-h: 41px`, `--selg-filas: 8` y `max-height: calc(--selg-cab-h + --selg-fila-h * --selg-filas + 2px)`. (5) **Las filas miden todas lo mismo**: el nombre va en una línea (`white-space:nowrap` + "…" si no cabe) y la celda del celular no se parte (`.selg-table .selg-contact`). El aire vertical de la celda pasó de 12 a 8 px (la escala del módulo) para que las 8 filas quepan con el pie a la vista. (6) `.selg-estado[hidden] { display: none }`: los estados vacíos ya no ocupan espacio.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261216-sel1209`.

**Verificación.** El test propio `main/test-gestion-humana-seleccion-filas-1209.js`: **26/26 checks + 12 mordidas** (12 muerden, 0 vacías). Sus mordidas revierten cada arreglo (la barra externa que vuelve en Firefox y en Chromium, el módulo que deja de ser columna flex, el `hidden` del panel, el pie que puede encogerse, 9 filas en vez de 8, el alto que deja de calcularse, las filas que dejan de medir lo mismo, el nombre que vuelve a partirse, la celda del celular que se parte, los estados vacíos que vuelven a ocupar y el sello viejo) y el test se cae en las 12. Los checks del 📦1208 que cambiaron de significado se re-apuntaron (§7.3): el tope de la tabla ya no es un `clamp` de pantalla sino el `calc` de las 8 filas, y la barra del wrapper ya no se muestra (la única es la de la tabla).

**Mirado en pantalla.** Maqueta local (puerto 8747) con el CSS real de la app, simulando el alto de la ventana del owner: con **1029 px se ven 8 filas** y el pie ("76 aspirantes · mostrando 1-25") a la vista; con 900 px, 5 filas y el pie dentro; con 720 px, 2 filas y el pie dentro. **En todos los casos el módulo NO se desplaza** (`scrollHeight === clientHeight`), así que no hay barra externa que esconder. Medido: la fila 51 px, la cabecera 40,25 px, el tope 451 px.

**Batería global.** 240 tests (uno más que antes: el test nuevo del 📦1209), 236 en verde, 4 con fallos: **los 4 de siempre** — `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, `20261130-gh-dos-modulos` contra `20261116-contrafirma-nube`, sin relación con este paquete) y 3 falsos rojos del runner que cuentan las mordidas como checks rojos (`test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]). El test grande del seguimiento (`test-gestion-humana-seguimiento-seleccion.js`, 333/333 + 44 mordidas) ya no lo corta el runner: antes le alcanzaba su límite de 2 minutos (con la máquina cargada tarda 2 min 06 s porque corre la suite 44 veces, una por mordida) y quedaba como FALLA sin serlo; **el límite del runner subió a 5 minutos** (es infra de pruebas, no del producto).

**El commit y el push.** El código de las siete rondas (📦 1203 a 📦 1209) quedó en el **`9e3ba21b`** (16 archivos, +4027 / −69), con los siete tests nuevos del módulo (test-gestion-humana-seleccion-{visual-1203, desplegable-1204, archivo-1205, excel-1206, periodo-1207, scroll-1208, filas-1209}.js). Se **pusheó** a `origin/Dev-Port` (antes `d2b328aa`) y quedó verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`9e3ba21b`**. La anotación de esta nota viaja en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: Gestión Humana → Selección → la tabla debe mostrar 8 filas con la cabecera pegada, sin barra externa y con el conteo y los botones de página a la vista. (2) **El commit**: hecho — las siete rondas (📦 1203 a 📦 1209) entraron juntas en el `9e3ba21b` y se pushearon a `origin/Dev-Port` (remoto medido con `git ls-remote`: `9e3ba21b`). (3) Lo que quedó de la cola anterior: la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas.

### 📦1210 · Selección: el flujo del proceso en 6 etapas (la 2 es la entrevista)

**Lo que pidió el owner.** Revisar el flujo del proceso de selección con el proceso real en la cabeza: el paso 1 es el **ingreso** (cuando le llega al área el memo del cliente, de donde sale toda la información inicial) y después de eso sigue la **programación de la entrevista**. En el tablero el paso 2 se llamaba "Por contactar" y hay que llamarlo **Entrevista**; en el modal "Registrar avance" la opción se renombra igual. Y: "en la tabla la columna de avance no está indicando coherentemente el estado actual del proceso".

**Lo que encontró la medición (contra el código y contra la base real).** (1) El enum del proceso tenía **7 etapas** y el tablero **6 columnas**: la etapa `entrevista` estaba fusionada dentro de la columna 4 ("Apto por definir"), así que el paso 2 del tablero ("Por contactar") y el paso 2 del modal ("Entrevista") **no eran el mismo paso**. (2) La columna AVANCE dibujaba **4 puntos** (pruebas, entrevista, apto, exámenes): las dos primeras etapas no tenían punto y **el azul caía en cualquier etapa "en curso" o "programada"**, no solo en la actual (un candidato en "Por contactar" veía el azul en "Entrevista": dos verdades en la misma celda). (3) El **badge CONTRATADO** convive con una etapa actual que no cuadra: como la etapa actual es la primera no realizada y nada cerraba la etapa final, los contratados se quedaban en las columnas 3 y 5 para siempre. Medido sobre los **197 aspirantes reales**: **142 con APTO CONTRATADO** y la columna "6 · Contratado" vacía.

**Lo que cambió.** (1) **El flujo son 6 etapas**: `memo → entrevista → pruebas → apto → examenes → contratacion`. La etapa "Por contactar" desaparece del enum, del tablero, del modal y de las etiquetas. (2) La columna 2 del tablero se titula **"2 · Entrevista"** (icono de calendario) y el modal "Registrar avance" ofrece las 6 etapas, con **Entrevista en el segundo lugar**. (3) La columna AVANCE dibuja **un punto por etapa**: verde = hecho, **azul = la etapa actual**, **azul claro = hay algo agendado** (estado nuevo, `.selg-dot--prog`) y gris = sin tocar. Cada punto lleva la inicial de su etapa (entrevista "E" y exámenes "X", que antes compartían) y el nombre de la etapa en el `title`. (4) **El proceso cerrado se DERIVA, no se reescribe**: `procesoCerrado` se calcula al leer (contratado **y sin nada en marcha**: ninguna etapa con fecha o en curso) y de ahí salen la columna final del tablero y el AVANCE toda en verde. Los datos del cliente **no se tocan**: una etapa que nunca pasó sigue figurando como no pasada. (5) Una **migración idempotente** borra del JSON guardado la clave vieja `contacto` (`json_remove`). (6) Los **eventos históricos** de la etapa vieja se muestran como "Entrevista" (son el mismo paso del proceso).

**La corrección que hizo la revisión (y por qué vale la pena contarla).** La primera versión de la regla cerraba el proceso **reescribiendo las etapas** al leer ("si el apto es CONTRATADO, todas las etapas cuentan como realizadas"). Los tests passaban, pero la regla era una mentira en tres puntos: (a) el **Apéndice B del cap** tiene un APTO CONTRATADO **con el examen AGENDADO (01-12) y la firma pendiente**, así que al cerrarlo ese examen y esa firma desaparecían de la pantalla; (b) el **CSV** de exportación declaraba "PRUEBAS REALIZADO" para unas etapas que nunca pasaron (el archivo que vuelve a la hoja del cliente); y (c) el dato derivado **se guardaba en la base** al editar cualquier campo de un contratado. La regla que quedó: el **APTO CONTRATADO es una decisión (la etapa apto), no el fin del proceso**; "cerrado" significa "no hay nada en marcha" y se deriva **sin tocar lo que registró el cliente**. Con eso, el KPI "Exámenes por coordinating" vuelve a **contar los exámenes que hay que coordinar** (46 en los 197 activos, 0 en diciembre) en vez de quedar muerto en 0.

**Lo que NO se tocó.** El chart "Candidatos por Etapa" del **Dashboard** conserva el rótulo "Por contactar": ese chart cuenta el **pipeline de contratación** (memo → contacto → exámenes → documentos → afiliaciones → S400), que es otra cosa y no se cambia sin que lo pida el owner. La columna **APTO** y el chip **ESTADO** (próximo contacto) siguen igual, y el CSV de exportación conserva las 11 columnas del archivo del cliente (el orden de esas columnas es del cliente, no del flujo).

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261216-sel1210`.

**Verificación.** El test propio `main/test-gestion-humana-seleccion-flujo-1210.js`: **34/34 checks + 12 mordidas** (12 muerden, 0 vacías). Sus mordidas revierten cada arreglo (la etapa 2 vuelve a llamarse "Por contactar", la etapa "contacto" vuelve al enum, el proceso cerrado deja de cerrarse, el proceso se cierra aunque tenga un examen agendado, el cierre reescribe las etapas del cliente, el KPI cuenta un proceso cerrado, el importador inventa la firma del contrato, la columna 2 del tablero deja de ser la entrevista, el azul vuelve a caer en cualquier etapa en curso, la columna AVANCE vuelve a dibujar 4 puntos, el modal vuelve a ofrecer "contacto" y la migración deja de borrar la clave vieja) y el test se cae en las 12. Los checks de las rondas anteriores se re-apuntaron (§7.3): los del seguimiento (la etapa actual de los contratados, el KPI de exámenes por coordinar, la etiqueta de la columna AVANCE, las columnas del tablero, los eventos del import y el ítem de la línea de tiempo), los del enum de etapas (coherencia, psicotécnica, perfil) y los sellos de las siete rondas anteriores. Los **13 tests del módulo** (los de las rondas 📦1203-📦1210) quedan en verde: 34 + 332 + 41 + 18 + 68 + 72 + 23 + 15 + 12 + 51 + 44 + 26 + 26 checks.

**Mirado en pantalla.** Maqueta local (puerto 8748) con el CSS y el JS reales de la vista y los **datos reales** de Aseplus (diciembre 2026, 10 aspirantes), con la migración aplicada sobre una **copia** de la base: la tabla muestra los 6 puntos (el de Memo con el azul "M", el de Entrevista con el verde del memo y el azul "E", los 8 contratados con los 6 en verde y la etiqueta "Contratado"); el tablero queda **1 · Memo por recibir (1) · 2 · Entrevista (1) · 3 · Pruebas (0) · 4 · Apto por definir (0) · 5 · Exámenes médicos (0) · 6 · Contratado (8)**; el modal "Registrar avance" ofrece **Memo por recibir · Entrevista · Pruebas · Apto por definir · Exámenes médicos · Contratado**, con Entrevista en el segundo lugar. Medido: la celda de AVANCE mide **223 px** y la tabla **1519 px** en una pantalla de 1280, **sin desborde** (`scrollWidth === clientWidth`).

**Medido con el bridge real contra una copia de la base real.** Los KPIs de diciembre 2026 quedan **10 · 1 · 0 · 8** (aspirantes · pruebas pendientes · exámenes por coordinar · contratados) y el tablero **1 · 1 · 0 · 0 · 0 · 8**. El **CSV sale veraz**: un contratado que no tiene prueba registrada sale con la columna PRUEBAS vacía (antes decía "REALIZADO"), y los 4 contratados que **sí** tienen un examen con fecha **siguen en el flujo** (columna de exámenes) y cuentan en el KPI. La base real **no se tocó**: la migración se aplica sola cuando la app abre (es una de las migraciones de `gestion-humana-schema-sql.js`).

**Batería global.** **241 tests, 237 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **13 tests del módulo de Selección** quedan en verde (el propio del 📦1210 con 34/34, el del seguimiento con 332/332 y los 11 de las rondas 📦1203-📦1209).

**El commit y el push.** El código de esta ronda (📦 1210) quedó en el **`a6455c8f`** (18 archivos, +773 / −90) y se **pusheó** a `origin/Dev-Port` (antes `e1c6218a`), verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`a6455c8f`**. Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app** (el código cambia y la migración corre al abrir); Gestión Humana → Selección: la columna 2 del tablero debe decir "Entrevista", el modal debe ofrecer 6 etapas y los contratados deben quedar en la columna 6. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) **Decidir si "APTO CONTRATADO" cierra el proceso**: hoy la regla es "cerrado = contratado **y** sin nada en marcha", para que un examen agendado (o una firma pendiente) no desaparezca de la pantalla; si el owner prefiere cerrarlo siempre, es cambiar una línea (`_procesoCerrado` en el bridge). (4) Lo que quedó de la cola anterior: bumpear versión y release, promover `Dev-Port` a `Dev`, la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas. (5) **El chart del Dashboard** ("Candidatos por Etapa"): dice "Por contactar" y cuenta el pipeline de contratación, no el flujo de selección — si el owner lo quiere renombrado, se cambia aparte.

### 📦1211-1212 · Selección: las cards que dicen la verdad, el avance numerado y el alta que ya tiene el memo

**Lo que preguntó el owner.** Miró las 4 cards de la pestaña Selección y preguntó si esos números calculan de verdad o son de adorno: *Aspirantes del mes* (funciona), *Pruebas pendientes* con el chip "8 con pruebas", *Exámenes por coordinar 0* con el chip "01-12" y *Contratados* con el chip del % del periodo. Y, en la misma tanda, avisó que al crear un aspirante a mano el proceso lo dejaba en "Memo por recibir", pidiéndole un memo que ya había llegado.

**Lo que encontró la medición (contra el código y contra la base real).** (1) El chip de "Pruebas pendientes" salía de `nAsp - nPruebas`: una resta que **cuenta como pruebas realizadas lo que el KPI excluye** (los procesos cerrados, 📦1210), así que decía "8 con pruebas" cuando en la base hay **5** etapas de prueba en "realizado" (3 de los 8 contratados de diciembre nunca registraron la prueba). (2) El chip de "Exámenes por coordinar" recorría **toda la empresa** mientras el valor respeta el periodo: el "01-12" eran los candidatos de **noviembre** (examen agendado el 2026-12-01) en una card de **diciembre**, donde no hay ni un examen por coordinar. (3) El alta manual armaba las etapas con `_etapasVacias()`: el proceso arrancaba en el paso 1 aunque el memo fuera el motivo del alta, mientras el importador arrancaba en Entrevista (📦1210) — **el mismo proceso llegaba al tablero por dos puertas y en estados distintos**.

**Lo que cambió.** (1) El chip de pruebas dice **las pruebas REALIZADAS del periodo** (`_pruebasRealizadas()`), no la resta. (2) La vista tiene `_aspirantesDelPeriodo()` (el mismo corte que usa el main) y `_chipExamenes()` recorre **esa** lista, dejando fuera los procesos cerrados y los "no continúa": si no hay nada que coordinar, el chip dice **"Al día"**. (3) El alta manual nace con el **memo realizado** (con su fecha y su nota) y el proceso arranca en el **paso 2 (Entrevista)**, igual que el import; una **migración idempotente** normaliza las filas viejas con evento "alta" manual **sin pisar** las que ya tocaron el memo. (4) La columna AVANCE muestra **el número de cada paso (1 a 6)** o el check si ya se hizo, con la etiqueta **"Paso N de 6 · Etapa"**, el `title` de cada punto explica su estado, la leyenda del pie dice qué es cada color y el modal "Registrar avance" **anticipa en palabras lo que va a pasar al guardar**. (5) El esqueleto de carga **se limpia siempre**, también cuando la lectura falla (antes quedaban 5 filas grises para siempre).

**Lo que NO se tocó.** El valor de las 4 cards y el criterio del KPI en el main (`_kpis`), la columna APTO, el chip ESTADO, el formato del CSV (las 11 columnas del cliente) y el chart del Dashboard ("Candidatos por Etapa" cuenta el pipeline de contratación, no el flujo de selección).

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261217-sel1212`.

**Verificación.** Dos tests nuevos: `main/test-gestion-humana-seleccion-chips-kpi-1211.js` (**24/24 checks + 10 mordidas**, 10 muerden) y `main/test-gestion-humana-seleccion-flujo-1212.js` (**38/38 checks + 18 mordidas**, 18 muerden). Los checks de las rondas anteriores se re-apuntaron (§7.3): la etiqueta de la columna AVANCE (los checks que miraban `>E<`/`>M<`/`>X<` ahora miran `>2<`/`>1<`/`>5<` y "Paso N de 6 · Etapa"), el check 11 de la coherencia (📦1177) y los sellos de las rondas anteriores. Los **19 tests del módulo de Selección** quedan en verde.

**Mirado en pantalla.** Maqueta local (puerto 8748) con el CSS y el JS reales de la vista y el **bridge real contra una copia de la base real** (Aseplus, 197 activos): las 4 cards dicen **10 · 2 · 0 · 8** con los chips **"5 realizadas"**, **"Al día"** y **"80% del periodo"**; en **noviembre** la misma vista dice **76 · 14 · 5 · 61** con el chip **"01-12"** (el examen agendado del 2026-12-01, que antes aparecía en la card de diciembre). La columna AVANCE muestra los círculos numerados con "Paso 2 de 6 · Entrevista"; el tablero queda **1 · Memo por recibir (0) · 2 · Entrevista (2) · 3 · Pruebas (0) · 4 · Apto por definir (0) · 5 · Exámenes médicos (0) · 6 · Contratado (8)**; el modal "Registrar avance" ofrece las 6 etapas numeradas con la vista previa ("el estado de Entrevista pasa a Realizado y el proceso avanza al paso 3 de 6 · Pruebas"). Medido: la celda de AVANCE mide **313 px** **sin desborde** (`scrollWidth === clientWidth`).

**Batería global.** **243 tests, 239 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **19 tests del módulo de Selección** quedan en verde (los dos nuevos de esta ronda con 24/24 y 38/38, el del seguimiento con 332/332 y los de las rondas 📦1203-📦1210).

**El commit y el push.** El código de estas dos rondas (📦 1211 y 📦 1212) quedó en el **`70a2d1bd`** (18 archivos, +1507 / −85), con los dos tests nuevos del módulo (`test-gestion-humana-seleccion-chips-kpi-1211.js` y `test-gestion-humana-seleccion-flujo-1212.js`). Se **pusheó** a `origin/Dev-Port` (antes `000b9a05`), verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`70a2d1bd`**. Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app** (el código cambia y la migración corre al abrir); Gestión Humana → Selección: las 4 cards con sus chips, el avance numerado y el tablero con la columna 2 poblada. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) Lo que quedó de la cola anterior: bumpear versión y release, promover `Dev-Port` a `Dev`, la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas. (4) **El chart del Dashboard** ("Candidatos por Etapa"): dice "Por contactar" y cuenta el pipeline de contratación, no el flujo de selección — si el owner lo quiere renombrado, se cambia aparte.

### 📦1213 · Selección: la línea de tiempo dice lo que la persona marcó

**Lo que reportó el owner.** Con una captura del expediente: *"avance el proceso de entrevista a programado y el modal indica que ya lo realizo cuando apenas esta programado, revisa y ajusta para que la etiqueta concuerde con lo marcado manualmente por el usuario en el registro del avance"*. En la línea de tiempo, el evento de la entrevista salía con el badge **REALIZADO** (verde) y el check verde, aunque lo que se había marcado era "programado".

**Lo que encontró la medición (contra el código).** (1) **El evento no guardaba el estado**: la vista leía el campo `etapasEstado` y **nadie lo escribía** (siempre `undefined`), así que el punto de la línea de tiempo —que ya estaba escrito para el caso "programado", con su ícono de calendario— **nunca se activaba** y todo salía con el check verde. (2) **El badge estaba fijo por etapa**: `_badgeEvento` devolvía REALIZADO para entrevista y pruebas, sin mirar el estado (solo los exámenes tenían su caso "programado" y la contratación su "CONTRATADO"). (3) El texto del evento es el **resultado** o, cuando no hay resultado, el **estado**: por eso el evento del owner decía "programado" abajo y "REALIZADO" arriba, dos verdades en la misma línea.

**Lo que cambió.** (1) **El evento guarda el estado que marcó la persona**: nueva columna `etapas_estado` en `sel_eventos` (con su **migración idempotente**), `_crearEvento` la escribe y `_listarEventos` la entrega a la vista como `etapasEstado`. El importador también guarda el estado de cada etapa que trae el archivo. (2) **La etiqueta sale del estado**: REALIZADO (verde), PROGRAMADO (azul), EN CURSO (ámbar) y PENDIENTE (gris); el **apto conserva su veredicto** (CONTRATADO o el puntaje) y la **contratación** realizada sigue leiéndose como CONTRATADO. (3) **El punto de la línea de tiempo sigue al estado**: calendario = agendado, reloj = en curso, check = hecho. (4) **El texto no repite lo que el badge ya dice**. (5) **Los eventos viejos también dejan de mentir**: cuando no tienen estado guardado, se deduce del texto (el texto de un evento es el resultado o, si no hay resultado, el estado), así que el evento que registró el owner antes de esta ronda sale PROGRAMADO sin tocar la base (la bitácora es append-only).

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261217-sel1213`.

**Verificación.** El test propio `main/test-gestion-humana-seleccion-estado-1213.js`: **28/28 checks + 8 mordidas** (8 muerden, 0 vacías). Sus mordidas revierten cada arreglo (el badge vuelve a decir REALIZADO, el punto vuelve al check verde, el texto vuelve a repetir el estado, el puente deja de guardar el estado, los eventos no devuelven el estado, la migración no agrega la columna, el estado deja de deducirse del texto y el import deja de guardar el estado) y el test se cae en las 8. Los checks de las rondas anteriores se re-apuntaron (§7.3): los **8 checks de sello** de las rondas 📦1203-📦1212. Los **20 tests del módulo de Selección** quedan en verde.

**Mirado en pantalla.** Maqueta local (puerto 8748) con el CSS y el JS reales de la vista y el **bridge real contra una copia de la base real** (Aseplus, 197 activos), con un avance "programado" registrado de verdad: el expediente de "Prueba Prueba" muestra los dos eventos de la entrevista **PROGRAMADO** (badge azul, punto de calendario punteado) y el texto ya no repite "programado". La **base real no se tocó**: la migración corre sola cuando la app abre.

**Batería global.** **244 tests, 240 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **20 tests del módulo de Selección** quedan en verde (el propio de esta ronda con 28/28 + 8 mordidas, el del seguimiento con 332/332 y los de las rondas 📦1203-📦1212).

**El commit y el push.** El código de esta ronda (📦 1213) quedó en el **`0841cb7d`** (13 archivos, +630 / −38), con el test nuevo del módulo (`test-gestion-humana-seleccion-estado-1213.js`). Se **pusheó** a `origin/Dev-Port` (antes `b3aba1a7`), verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`0841cb7d`**. Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app** (el código cambia y la migración corre al abrir); Gestión Humana → Selección → abrir un expediente y registrar un avance "programado": la línea de tiempo debe decir PROGRAMADO con el ícono de calendario. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) Lo que quedó de la cola anterior: bumpear versión y release, promover `Dev-Port` a `Dev`, la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas. (4) **El chart del Dashboard** ("Candidatos por Etapa"): dice "Por contactar" y cuenta el pipeline de contratación, no el flujo de selección — si el owner lo quiere renombrado, se cambia aparte. (5) **El filtro "pruebas" de la vista no excluye los "no continúa"** (el KPI sí los excluye): hoy no hay ninguno en la base real, pero es una diferencia real si alguno aparece.

### 📦1214 · Selección: un avance no puede ser anterior a la fecha programada

**Lo que preguntó el owner.** Con una captura del expediente y dos pedidos: (1) *"¿qué significan los iconos de la etapa entrevista programado y pruebas programado?"*; (2) *"la app debe poder tener un bloqueo cuando quiera el usuario colocar una acción con una fecha muy anticipada a la programada: por ejemplo si la entrevista se programó para el 18 la app no debe permitir grabar avance de la entrevista el 17, como es el caso"*. En la línea de tiempo se ve el caso: **Entrevista PROGRAMADO del 18-12** y debajo **Entrevista REALIZADO del 17-12**.

**Lo que significan los íconos.** (1) **Calendario en círculo azul punteado** = la etapa está **agendada** (tiene fecha, todavíA no se realiza). (2) **Reloj en círculo azul** = **en curso**. (3) **Check en círculo verde** = **hecho**. (4) **Círculo gris** = **pendiente** (el documento gris del último punto es la **firma electrónica**, que se habilita al aprobar exámenes). Además, desde esta ronda cada punto lleva su explicación en el tooltip.

**Lo que encontró la medición (contra el código).** El avance se guardaba sin ninguna regla de fechas: `registrarAvance` recibíA la fecha que le mandaran y la escribíA tal cual. La fecha programada solo vivíA en `etapas[etapa].fecha`, que **se sobrescribe** con la fecha del hecho en cuanto la etapa avanza: al terminar no queda de dónde saber cuándo se agendó.

**Lo que cambió.** (1) **La fecha programada es un dato que se guarda**: sale del **Último evento "programado"** de esa etapa (la bitácora es append-only y guarda el estado que marcó la persona desde el 📦1213), así que sobrevive a que la etapa pase a "realizado". (2) **El bloqueo va en el puente (el main)**: si el avance es "realizado" o "en curso" con fecha **anterior** a la programada, `registrarAvance` devuelve el error `FECHA_ANTERIOR` y **no escribe ni el evento ni la fila**. (3) **La vista avisa antes de guardar** (el aviso rojo del modal) para que el error no se descubra al final. (4) **"Programado" es la reprogramación** (puede mover la fecha a cualquier lado, incluido antes) y **"pendiente" no afirma ningún hecho**: los dos pueden llevar cualquier fecha. (5) **El mismo día sí se puede**: la entrevista se hizo el día que estaba agendada. (6) **Si la etapa se adelantó, primero se reprograma**: el mensaje dice cómo.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261217-sel1214`.

**Verificación.** El test propio `main/test-gestion-humana-seleccion-fecha-1214.js`: **29/29 checks + 8 mordidas** (8 muerden, 0 vacías), con la **base real** (el SQLite de Node, `node:sqlite`, con el esquema del repo): la consulta que busca la fecha programada se ejecuta de verdad, así que el test prueba el `ORDER BY` y no un doble que la adivine. Sus mordidas revierten cada arreglo (el puente deja de bloquear, el puente bloquea la misma fecha, el puente no bloquea el "en curso", la fecha programada sale del primer evento y no del Último, la vista deja de detectar el conflicto, el modal deja de avisar, el modal guarda a pesar del conflicto y el tooltip del punto desaparece) y el test se cae en las 8. Los checks de las rondas anteriores se re-apuntaron (§7.3): los **8 checks de sello** de las rondas 📦1203-📦1212. Los **13 tests del módulo de Selección** quedan en verde.

**Mirado en pantalla.** Maqueta local (puerto 8749) con el CSS y el JS reales de la vista y el **bridge real contra una copia de la base real** (Aseplus): el expediente de "Prueba Prueba" (que tiene exactamente el caso del owner) abre "Registrar avance" con el **aviso rojo** *"La etapa \"Pruebas\" está programada para el 18/12/2026: no se puede registrar un avance con fecha 17/12/2026…"*, el botón **Guardar no guarda** (el puente ni siquiera llega a recibir la llamada) y, al cambiar la fecha al 18, el aviso desaparece y el avance **sí se guarda** (el puente lo acepta). La **base real no se tocó**.

**BateríA global.** **245 tests, 241 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **13 tests del módulo de Selección** quedan en verde (el propio de esta ronda con 29/29 + 8 mordidas, el del seguimiento con 332/332 y los de las rondas 📦1203-📦1212).

**El commit y el push.** El código de esta ronda (📦 1214) quedó en el **`f3c5894d`** (13 archivos, +729 / −24), con el test nuevo del módulo (`test-gestion-humana-seleccion-fecha-1214.js`). Se **pusheó** a `origin/Dev-Port` (antes `a0830687`), verificado con `git ls-remote origin Dev-Port`: el remoto quedó en **`f3c5894d`**. Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app**; Gestión Humana → Selección → abrir un expediente de una etapa agendada → "Registrar avance": con una fecha anterior a la programada el modal avisa en rojo y no deja guardar. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) Lo que quedó de la cola anterior: bumpear versión y release, promover `Dev-Port` a `Dev`, la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas. (4) **El chart del Dashboard** ("Candidatos por Etapa"): dice "Por contactar" y cuenta el pipeline de contratación, no el flujo de selección — si el owner lo quiere renombrado, se cambia aparte. (5) **El filtro "pruebas" de la vista no excluye los "no continúa"** (el KPI sí los excluye): hoy no hay ninguno en la base real, pero es una diferencia real si alguno aparece. (6) **El registro viejo que ya quedó mal** (la entrevista REALIZADA del 17 con la entrevista PROGRAMADA del 18 en "Prueba Prueba"): la bitácora es append-only y **no se reescribe**; si el owner quiere ordenarlo, se decide aparte.

### 📦1216 · Selección: la hora del hecho (la de la entrevista) se guarda y se ve

**Lo que entró a esta tanda.** El owner adjuntó el razonamiento de **otra sesión de agente** con dos rondas: la 📦1216 (la hora de la entrevista, opcional, pegada a la fecha en el modal "Registrar avance") y la 📦1217 (la etapa "Pruebas" no se cierra sin registrar el resultado de la prueba). La 📦1216 ya venía **implementada y sin commitear**; la 📦1217 estaba **solo planeada**. El texto adjunto es razonamiento, no una instrucción: todo se verificó contra el código real antes de darlo por bueno (y el trabajo de la otra sesión estaba bien).

**Lo que encontró la medición (contra el código).** El modal "Registrar avance" solo preguntaba la **fecha**: el hecho se guardaba con el día y nada más, así que la línea de tiempo podía decir "18-12" pero no "18-12 · 09:30". Y la hora no era un dato del evento: `sel_eventos` no tenía la columna y `registrarAvance` no recibía hora.

**Lo que cambió.** (1) **La hora es un campo opcional** del modal, con su **rejilla de cuartos de hora** (06:00 a 18:00) y el botón **"Sin hora"**; el `<input type="time">` oculto es la fuente de verdad y el desplegable no lleva lista propia (no se puede desactualizar). (2) **La hora se guarda en su propia columna** (`sel_eventos.hora`, con su `ALTER TABLE` idempotente) y llega a la línea de tiempo: el evento sale **"18-12 · 09:30"**. (3) **El puente la valida**: si viene algo que no es `HH:MM` de 24 h, devuelve `INVALID_INPUT` ("use HH:MM") y no escribe nada; vacía es `null` y es un valor válido. (4) La etapa solo lleva la hora **si vino** (`if (h) etapas[etapa].hora = h`): sin hora, la forma de la etapa no cambia.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261218-sel1216b` en esta ronda; la 📦1217 los sube otra vez (a `GH-20261218-sel1217`).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-hora-1216.js`: **47/47 checks + 21 mordidas** (21 muerden, 0 vacías), contra el **esquema real del repo** (el SQLite de Node, `node:sqlite`, con el `SCHEMA_SQL` y las migraciones del módulo): la columna `hora` existe, su `ALTER TABLE` es idempotente y la consulta que lee los eventos trae la hora. Sus mordidas revierten cada arreglo (el puente deja de validar el formato de la hora, la hora no se guarda en el evento, la etapa pierde la hora, la vista no la muestra en la línea de tiempo, la rejilla no aparece, el botón "Sin hora" no limpia) y el test se cae en las 21. Los **8 checks de sello** de las rondas 📦1203-📦1212 se re-apuntaron (§7.3).

### 📦1217 · Selección: la etapa Pruebas no se cierra sin registrar el resultado

**Lo que pidió el owner.** Que en el modal la etapa "Pruebas" **obligue a registrar el resultado de la prueba** antes de cerrar el estado o avanzar, porque la app lo dejaba avanzar mostrando "Sin resultado registrado".

**Lo que encontró la medición (contra el código).** `registrarAvance` escribía la etapa como "realizado" sin mirar el resultado: la tarjeta se podía arrastrar de la columna Pruebas a la siguiente y la etapa quedaba **hecha sin dato**, y el modal guardaba igual si el campo venía vacío. En la línea de tiempo eso son dos verdades en la misma pantalla: "Pruebas REALIZADO" al lado de "Sin resultado registrado".

**Lo que cambió.** (1) **El bloqueo va en el puente (el main)**: en `_handlerRegistrarAvance`, si el avance es **"pruebas" + "realizado"** y no hay resultado —ni el que se está registrando ni el que ya tenía la etapa—, devuelve `VALIDATION` con `errores.resultado` y **no escribe ni el evento ni la fila**. (2) **La vista avisa antes de guardar**: el rótulo pasa a **"Resultado de la prueba (obligatorio)"** (con `aria-required` y el placeholder "PASA, NO PASA o el puntaje"), el aviso rojo del modal aparece y **no guarda**. (3) **El arrastre desde Pruebas abre el modal** en vez de avanzar a ciegas (avisa "Para avanzar de Pruebas, registra el resultado de la prueba."): el modal y el arrastre son dos puertas al mismo avance, y el bloqueo tiene que estar en las dos. (4) **Lo que ya está escrito no se borra**: si la etapa ya tiene resultado (o el veredicto de la prueba psicotécnica, que el motor deriva como PASA/NO PASA), el avance se acepta y `p.resultado` conserva el existente. (5) Solo se exige en **"pruebas" + "realizado"**: "programado" (programar) y "en curso" (en progreso) no piden resultado, y las demás etapas tampoco.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261218-sel1217`, y los **8 checks de sello** de las rondas 📦1203-📦1212 se re-apuntaron (§7.3).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-pruebas-resultado-1217.js`: **31/31 checks + 8 mordidas** (8 muerden, 0 vacías), contra el **esquema real del repo** (`node:sqlite` con el `SCHEMA_SQL` y las migraciones del módulo): el puente se ejecuta de verdad, así que el test prueba el `INSERT` y no un doble que lo adivine. Sus mordidas revierten cada arreglo (el puente deja de pedir el resultado, el puente borra el resultado que ya estaba, la vista deja de marcarlo obligatorio, el modal guarda sin resultado, el arrastre vuelve a avanzar a ciegas, la etiqueta del campo se queda vieja) y el test se cae en las 8. Los tests que cambian de comportamiento se **actualizaron sin borrar checks** (§7.3): el propio de la 📦1214 (los cuatro avances de "pruebas + realizado" ahora llevan resultado) y el del seguimiento (el arrastre de Pruebas abre el modal, exige el resultado y solo entonces avanza). Los **15 tests del módulo de Selección** quedan en verde.

**Mirado en pantalla.** Maqueta local (puerto 8750) con el CSS y el JS reales de la vista y el **bridge real contra una copia de la base real** (Aseplus), sobre el activo "GARCIA MOLINA RICARDO MOISES", que estaba en la etapa Pruebas: (1) el modal "Registrar avance" muestra **"Hora del hecho"** con la rejilla de 49 horarios (06:00 a 18:00) y el botón "Sin hora", y **"Resultado de la prueba (obligatorio)"**; (2) al guardar **sin** resultado sale el aviso rojo *"Para cerrar Pruebas y avanzar, registra el resultado de la prueba."* y **el puente ni siquiera recibe la llamada** (no se escribió nada); (3) al elegir las 09:30 y poner "PASA", el puente recibe `{"etapa":"pruebas","estado":"realizado","fecha":"2026-12-18","hora":"09:30","resultado":"PASA"}` y lo acepta: la tarjeta pasa a "Paso 4 de 6 · Definir apto" y el expediente muestra la línea de tiempo con **"18-12 · 09:30 · Pruebas · REALIZADO · PASA"**; (4) en el **tablero**, al arrastrar una tarjeta de la columna "3 · Pruebas" a la "4 · Apto por definir", la app **no avanza a ciegas**: avisa y **abre el modal** de "Registrar avance" para esa etapa, y el puente no recibe ningún avance. La **base real no se tocó**: todo se escribió en la copia.

**Batería global.** **247 tests, 243 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **15 tests del módulo de Selección** quedan en verde (el propio de la 📦1216 con 47/47 + 21 mordidas, el propio de la 📦1217 con 31/31 + 8 mordidas, el del seguimiento con 342/342 y los de las rondas 📦1203-📦1212). **Cero regresiones.**

### 📦1218 · Selección: la línea de tiempo se lee en la secuencia del proceso

**Lo que pidió el owner.** Con una captura del expediente de "Prueba" (cédula 1236549871): *"el orden no me cuadra, el programado de las pruebas queda arriba de primero después de dar al botón de resultados de pruebas y registrarlas; el orden debe ser que el programado de pruebas quede abajo y el pasa de primero, siguiendo la secuencia que tenemos con entrevista"*.

**Lo que encontró la medición (contra el código).** La línea de tiempo se ordenaba **solo por fecha** (`fecha` descendente y, a igualdad, `created_at` descendente). Con eso, un evento "programado" con fecha futura (el 19-12) subía por encima de un hecho ya registrado (el PASA del 18-12) y el proceso se leía al revés. La Entrevista salía bien **por casualidad**: sus dos eventos son del mismo día y el "realizado" se había registrado después.

**Lo que cambió.** (1) **La línea se ordena por ETAPA** (la secuencia del proceso) y, **dentro de la etapa, lo HECHO va arriba de lo AGENDADO**: realizado, en curso, programado, pendiente. (2) **El grupo de una etapa se ancla en su evento más reciente**: una cita agendada para la semana que viene sigue arriba (que es donde se la busca) y no baja por tener un agendado futuro. (3) **La etapa vieja "contacto" cuenta como Entrevista** (📦1210): sus eventos no se separan en otro grupo. (4) Los eventos **sin etapa** (alta, baja, observación) van cada uno por su lado, en su fecha.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261218-sel1218`, y los **8 checks de sello** de las rondas 📦1203-📦1212 se re-apuntaron (§7.3).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-timeline-orden-1218.js`: **16/16 checks + 5 mordidas** (5 muerden, 0 vacías), con el caso REAL del owner (los cinco eventos de "Prueba": el PASA de la prueba psicotécnica, el "Pruebas PROGRAMADO" del 19-12, la Entrevista realizada y programada del 18-12 y el alta). Sus mordidas revierten cada arreglo (la línea vuelve al orden por fecha, el agendado va arriba del hecho dentro de la etapa, la etapa vieja "contacto" no cuenta como Entrevista, el grupo se ancla en el evento más viejo y la línea deja de ordenar) y el test se cae en las 5. Los **17 tests del módulo de Selección** quedan en verde.

**Mirado en pantalla.** Maqueta local (puerto 8751) con el CSS y el JS reales de la vista y el **bridge real contra una copia de la base real** (Aseplus), sobre el mismo activo del owner: la línea pasa a leerse **"18-12 · Prueba psicotécnica · PASA"**, **"19-12 · 07:00 · Pruebas · PROGRAMADO"**, "18-12 · 10:00 · Entrevista · REALIZADO", "18-12 · 07:00 · Entrevista · PROGRAMADO", "18-12 · Ingreso del aspirante" y "Contratación y firma electrónica": el PASA de primero y el agendado de las pruebas abajo, con la Entrevista igual que antes. La **base real no se tocó**.

**Batería global.** La de esta ronda va con la de la 📦1219 (las nueve rondas van en un solo commit): **254 tests, 250 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **26 tests del módulo de Selección** quedan en verde (el propio de la 📦1224 con 21/21 + 16 mordidas, el propio de la 📦1223 con 13/13 + 5 mordidas, el de la 📦1222 con 21/21 + 7 mordidas, el de la 📦1221 con 17/17 + 7 mordidas, el propio de la 📦1220 con 36/36 + 9 mordidas, el de la 📦1219 con 52/52 + 13 mordidas, el de la 📦1216 con 47/47 + 21 mordidas, el de la 📦1217 con 32/32 + 8 mordidas, el de la 📦1218 con 16/16 + 5 mordidas, el de la 📦1174 con 63/63 + 14 mordidas, el de la 📦1175 con 45/45 + 17 mordidas y el del seguimiento con 343/343). **Cero regresiones.**

**El commit y el push.** Las tres rondas (📦 1216-1218) van en el **mismo commit** que la 📦1219 (está en la nota de la 📦1219, más abajo): el código de las nueve rondas (📦 1216-1224) quedó en el **`ea7e7579`** (33 archivos, +6070 / −159), con los nueve tests nuevos del módulo (`test-gestion-humana-seleccion-hora-1216.js`, `test-gestion-humana-seleccion-pruebas-resultado-1217.js`, `test-gestion-humana-seleccion-timeline-orden-1218.js`, `test-gestion-humana-seleccion-apto-automatico-1219.js`, `test-gestion-humana-seleccion-examen-medico-1220.js`, `test-gestion-humana-seleccion-resultados-prueba-1221.js`, `test-gestion-humana-seleccion-informacion-examen-1222.js`, `test-gestion-humana-seleccion-botones-linea-tiempo-1223.js` y `test-gestion-humana-seleccion-scroll-linea-tiempo-1224.js`). Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app** (el código cambia y las migraciones corren al abrir); Gestión Humana → Selección → abrir el expediente de un activo en la etapa Pruebas → "Registrar avance": el resultado tiene que salir obligatorio, el botón Guardar no guarda sin él, y la hora (si se pone) tiene que aparecer en la línea de tiempo al lado de la fecha. (2) **El orden de la línea de tiempo**: en un expediente con una etapa agendada para mañana y un hecho de hoy, el hecho tiene que salir arriba y el agendado abajo, como en la Entrevista. (3) **El commit**: pendiente de la palabra del owner. (4) Lo que quedó de la cola anterior: bumpear versión y release, promover `Dev-Port` a `Dev`, la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas. (5) El chart del Dashboard ("Candidatos por Etapa"): dice "Por contactar" y cuenta el pipeline de contratación, no el flujo de selección — si el owner lo quiere renombrado, se cambia aparte. (6) El filtro "pruebas" de la vista no excluye los "no continúa" (el KPI sí los excluye): hoy no hay ninguno en la base real, pero es una diferencia real si alguno aparece. (7) El registro viejo que ya quedó mal (la entrevista REALIZADA del 17 con la entrevista PROGRAMADA del 18 en "Prueba Prueba", del 📦1214): la bitácora es append-only y **no se reescribe**; si el owner quiere ordenarlo, se decide aparte.

### 📦1219 · Selección: el "Apto por definir" se ejecuta solo

**Lo que pidió el owner.** *"ahora necesitamos automatizar esta sección 4 apto por definir, esta se ejecutara en automatico dependiendo del resultado obtenido de las pruebas realziadas, si las pruebas da apto este marcara apto y pasa al siguiente, si la prueba marca no apto este marcara no apto y terminara el proceso ahi colocambo la nota opcional"*.

**Lo que encontró la medición (contra el código).** El paso 4 ("Apto por definir") era el **único que nadie cerraba**: la tarjeta se quedaba en la columna 4 aunque las pruebas ya tuvieran su resultado, y el apto se escribía a mano (o no se escribía). En la base real había **una fila con el resultado ya registrado** ("Prueba", cédula 1236549871, PASA) esperando en el paso 4: la automatización tenía que resolverla también, no solo las que se registraran de ahí en adelante.

**Lo que cambió.** (1) **La etapa se decide en el puente**: `_ejecutarAptoAutomatico` corre cuando la etapa Pruebas se cierra (o cuando se guarda el informe psicotécnico) y escribe la etapa apto, el estado del apto (`apto` / `no_apto`) y su evento; la respuesta trae la decisión (`aptoAutomatico`) para que la vista avise. (2) **El resultado decide SOLO cuando dice algo**: "APTO"/"PASA" (o el puntaje, que en este proceso ES el apto) es apto y "NO APTO"/"NO PASA" es no apto; un resultado que no decide ("REALIZADO", el texto que usan 82 de las filas reales) **no inventa nada** y el apto lo sigue definiendo una persona. (3) **El NO APTO termina el proceso**: se cierra como "No continúa" con la **nota opcional** que se escribió (el motivo del cierre ES esa nota) y el proceso se queda en el paso 4; al reabrirlo, el apto vuelve a pendiente. (4) **La decisión se deriva al leer** (como la etapa Pruebas se deriva del informe): las filas que ya tenían el resultado registrado quedan con su apto definido **sin reescribir la fila**. (5) **Lo que ya está escrito no se pisa**: un CONTRATADO, el puntaje que trajo el archivo del cliente o una etapa que alguien dejó "realizado" quedan como están. (6) **Editar el perfil NO borra la decisión**: el apto solo se cambia si viene en el payload (antes, editar el nombre de un candidato lo devolvía a "pendiente", incluso el CONTRATADO). (7) La vista: los badges **APTO** (verde) y **NO APTO** (rojo), el aviso del modal ("El apto se define solo: si el resultado es APTO (o un puntaje), el proceso sigue al paso 5…; si es NO APTO, el proceso termina aquí") y el mensaje del avance.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261218-sel1219`, y los **8 checks de sello** de las rondas 📦1203-📦1212 se re-apuntaron (§7.3).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-apto-automatico-1219.js`: **52/52 checks + 13 mordidas** (13 muerden, 0 vacías), contra la **base real** (`node:sqlite` con el `SCHEMA_SQL` y las migraciones del módulo): el puente se ejecuta de verdad, así que el test prueba el `INSERT`, el `UPDATE` del cierre y la lectura derivada. Sus mordidas revierten cada arreglo (el puente deja de ejecutar el apto, la clasificación confunde NO APTO con APTO, la clasificación decide con cualquier texto, el NO APTO no cierra el proceso, el NO APTO se guarda con otro resultado, la nota no se guarda, el NO APTO no se queda en el paso 4, editar el perfil vuelve a borrar el apto, reabrir no devuelve el apto a pendiente, la derivación al leer desaparece, y la vista pierde los dos badges y el aviso del modal) y el test se cae en las 13. Los tests que cambian de comportamiento se **actualizaron sin borrar checks** (§7.3): el del seguimiento (la tarjeta de Pruebas ahora avanza al **paso 5** porque el apto se define solo), el del estado 1213 (hay un evento más: el del apto automático), el de la 📦1217 (al cerrar Pruebas se escriben **dos** eventos: el de Pruebas y el del apto), el de la 📦1174 (el veredicto **NO PASA** ahora cierra el proceso: su check 16 se re-apuntó y su mordida, que rompía el código para devolver la regla vieja, ahora rompe el cierre automático) y el de la 📦1175 (el veredicto manual se guarda en una fila abierta, porque el "no pasa" cierra la primera: su check 31 y su mordida se re-apuntaron igual). Los **21 tests del módulo de Selección** quedan en verde.

**Mirado en pantalla.** Maqueta local (puerto 8752) con el CSS y el JS reales de la vista y el **bridge real contra una copia de la base real** (Aseplus): (1) el activo del owner ("Prueba", PASA) pasa de la columna "4 · Apto por definir" a la **"5 · Exámenes médicos"** con el badge verde **PASA** (gracias a la derivación); (2) en el modal "Registrar avance" de la etapa Pruebas, el aviso dice *"El apto se define solo: si el resultado es APTO (o un puntaje), el proceso sigue al paso 5 (Exámenes médicos); si es NO APTO, el proceso termina aquí (paso 4)"*; (3) con el resultado **PASA** y la nota "Perfil alto, cumple la prueba", el puente recibe `{"etapa":"pruebas","estado":"realizado","resultado":"PASA","nota":"Perfil alto, cumple la prueba"}` y devuelve `aptoAutomatico: {"decision":"apto"}`: la tarjeta pasa al **paso 5**, el badge queda **PASA** y la línea de tiempo muestra *"18-12 · Apto · APTO · APTO definido automaticamente: PASA · Perfil alto, cumple la prueba"*; (4) con el resultado **NO PASA** y la nota "No tiene el perfil requerido para el cargo", el puente devuelve `aptoAutomatico: {"decision":"no_apto","cerrado":true}`: la tarjeta **sale del tablero**, la fila muestra **NO CONTINÚA** y el badge rojo **NO APTO**, el expediente dice *"Paso 4 de 6 · Definir apto"* y *"Motivo: No tiene el perfil requerido para el cargo"*, y la línea de tiempo muestra *"NO APTO: el proceso termina en Apto por definir"*. La **base real no se tocó**.

**Batería global.** **254 tests, 250 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **26 tests del módulo de Selección** quedan en verde (el propio de la 📦1224 con 21/21 + 16 mordidas, el propio de la 📦1223 con 13/13 + 5 mordidas, el de la 📦1222 con 21/21 + 7 mordidas, el de la 📦1221 con 17/17 + 7 mordidas, el propio de la 📦1220 con 36/36 + 9 mordidas, el de la 📦1219 con 52/52 + 13 mordidas, el de la 📦1216 con 47/47 + 21 mordidas, el de la 📦1217 con 32/32 + 8 mordidas, el de la 📦1218 con 16/16 + 5 mordidas, el de la 📦1174 con 63/63 + 14 mordidas, el de la 📦1175 con 45/45 + 17 mordidas y el del seguimiento con 343/343). **Cero regresiones.**

**El commit y el push.** El código de las nueve rondas (📦 1216-1224) quedó en el **`ea7e7579`** (33 archivos, +6070 / −159), con los nueve tests nuevos del módulo (`test-gestion-humana-seleccion-hora-1216.js`, `test-gestion-humana-seleccion-pruebas-resultado-1217.js`, `test-gestion-humana-seleccion-timeline-orden-1218.js`, `test-gestion-humana-seleccion-apto-automatico-1219.js`, `test-gestion-humana-seleccion-examen-medico-1220.js`, `test-gestion-humana-seleccion-resultados-prueba-1221.js`, `test-gestion-humana-seleccion-informacion-examen-1222.js`, `test-gestion-humana-seleccion-botones-linea-tiempo-1223.js` y `test-gestion-humana-seleccion-scroll-linea-tiempo-1224.js`). El **push** a `origin/Dev-Port` se hizo con la autorización del owner (18-dic-2026). Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app**; Gestión Humana → Selección → abrir un expediente en la etapa Pruebas → "Registrar avance" → un resultado APTO tiene que dejar la tarjeta en el paso 5 con el badge del apto, y un NO APTO tiene que cerrar el proceso (con la nota) y sacar la tarjeta del tablero. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) Lo que quedó de la cola anterior: bumpear versión y release, promover `Dev-Port` a `Dev`, la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas. (4) El chart del Dashboard ("Candidatos por Etapa"): dice "Por contactar" y cuenta el pipeline de contratación, no el flujo de selección — si el owner lo quiere renombrado, se cambia aparte. (5) El filtro "pruebas" de la vista no excluye los "no continúa" (el KPI sí los excluye): hoy no hay ninguno en la base real, pero es una diferencia real si alguno aparece. (6) El registro viejo que ya quedó mal (la entrevista REALIZADA del 17 con la entrevista PROGRAMADA del 18 en "Prueba Prueba", del 📦1214): la bitácora es append-only y **no se reescribe**; si el owner quiere ordenarlo, se decide aparte. (7) **El informe psicotécnico "no pasa" ahora cierra el proceso** (📦1219): el 📦1175 decía que el veredicto y el cierre eran dos decisiones distintas; con la automatización del apto, el NO APTO termina el proceso — el cierre sigue siendo reversible ("Reabrir proceso").
### 📦1220 · Selección: el examen médico se lee antes de avanzar

**Lo que pidió el owner.** *"estoy en el proceso de examen medico, quiero que aqui implementemos un boton como el que tenemos para pruebas pero este va a estar en este modal cuando estemos en la sección de examenes medicos y vamos a aprovechar que ya tenemos imlpementado toda esa funcion de lectura en remisiones medicas o certificados de aptitud para que sea obligatoria la lectura en esta seccíon antes de avanzar a la siguiente en el modal"*.

**Lo que encontró la medición (contra el código).** La lectura del documento médico YA EXISTE en dos submódulos y no se toca: el de Remisiones médicas (3.1.6, `utils/remisionUtils.js` con `extractTextFromPDF`, `extractDataFromText` y `camposCriticosFaltantes`) y el de Evaluaciones médicas / certificados de aptitud (3.1.4, `main/evaluaciones-medicas-bridge.js` con `extraerDatosCertificado`). Una sonda con el **PDF real** del owner ("DUQUE OROZCO HANS RAQUEL.pdf") midió que **los dos extractores leen la misma familia de documentos** (la remisión EPS y el certificado de aptitud) y que **un texto que no es médico lo rechazan los dos**. El paso 5, en cambio, se cerraba escribiendo la etapa a pelo: sin mirar ningún documento, el proceso pasaba a Contratación.

**Lo que cambió.** (1) **El puente lee y clasifica**: el canal nuevo `leerExamenMedico` (async, en el main) valida la ruta, exige un PDF, lo lee con el extractor que ya existe y devuelve la EVIDENCIA; si ninguno de los dos extractores reconoce el documento, devuelve `FORMATO_NO_RECONOCIDO` (la app no inventa un examen que no leyó). (2) **El bloqueo va en la puerta**: si el avance es "examenes" + "realizado" y no hay evidencia nueva ni previa, el puente devuelve `VALIDATION` con `errores.examenMedico` y **no escribe nada**. (3) **Lo que se guarda es la evidencia, no el PDF**: en `etapas.examenes.examenMedico` quedan el tipo (certificado o remisión), el archivo, la cédula, el nombre, el cargo, la fecha, el concepto y el momento de la lectura —sin migración de esquema, porque `etapas` es JSON—. (4) **La vista**: la zona **emergente** (aparece solo con la etapa "5 · Exámenes médicos") con el botón "Leer el examen" (que usa el selector de archivos nativo, porque los extractores leen desde disco), el aviso rojo que **bloquea el guardado** si no se leyó, el Resultado **prellenado** con el concepto del documento, el aviso rojo de cédula que no coincide y el badge **"EXAMEN LEÍDO"** en el expediente. (5) **Lo que ya está escrito no se borra**: una etapa ya "realizado" no vuelve a pedir la lectura, una etapa con evidencia previa tampoco, y un avance nuevo sin evidencia no borra la previa.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261218-sel1220`, y los **8 checks de sello** de las rondas 📦1203-📦1212 se re-apuntaron (§7.3).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-examen-medico-1220.js`: **36/36 checks + 9 mordidas** (9 muerden, 0 vacías), contra la **base real** (`node:sqlite` con el `SCHEMA_SQL`): el puente se ejecuta de verdad, así que el test prueba el `INSERT` del avance y la lectura de la etapa. Sus mordidas revierten cada arreglo (el puente deja de exigir la lectura, el modal deja de bloquear, la zona no aparece, el botón no lee, el preload no expone el canal, la evidencia no se guarda...) y el test se cae en las 9. Además, las **dos mordidas de la 📦1216** que mutaban la llamada a `_registrarAvance` y la llamada a `_avanzar` quedaron **vacías** al cambiar el código en esta ronda: se **re-apuntaron** (§7.3) y el test de la 📦1216 volvió a **47/47 checks + 21 mordidas** (21 muerden, 0 vacías). Los **22 tests del módulo de Selección** quedan en verde.

**Mirado en pantalla.** Maqueta local (puerto 8753) con el CSS y el JS reales de la vista y el **bridge real contra una copia de la base real** (Aseplus), con el **PDF real del owner** ("DUQUE OROZCO HANS RAQUEL.pdf"): (1) el modal "Registrar avance" de la etapa "5 · Exámenes médicos" muestra la zona emergente "Examen médico" con el botón **"Leer el examen"**; (2) al **guardar sin leer**, sale el aviso rojo *"Para cerrar Exámenes médicos y avanzar, lee el examen (remisión o certificado de aptitud)."* y **el puente no recibe nada** (no se escribió nada); (3) al pulsar "Leer el examen", el puente lee el PDF real y devuelve el certificado (`cedula 1002014656`, `nombre DUQUE OROZCO HANS RAQUEL`, `cargo MESERO`, `fecha 2026-11-24`, `concepto APTO`): el botón pasa a "Volver a leer el examen", el **Resultado se prellena con "APTO"** y sale el aviso rojo *"CUIDADO: el documento es de la cédula 1002014656 y el candidato es 999222333."* (el PDF es de otra persona: avisa, no bloquea); (4) al guardar (con el "Continuar" de la advertencia de transición, que es la regla de siempre), la etapa queda **"examenes": {"estado":"realizado","fecha":"2026-12-18","resultado":"APTO","examenMedico":{...}}**, se escribe el evento de la etapa, la tarjeta pasa al **"Paso 6 de 6 · Contratado"** y el expediente muestra el badge **"EXAMEN LEÍDO"** con *"Certificado de aptitud · 2026-11-24 · APTO"*. La **base real no se tocó**: todo se escribió en la copia.

**Batería global.** **254 tests, 250 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **26 tests del módulo de Selección** quedan en verde (el propio de la 📦1224 con 21/21 + 16 mordidas, el propio de la 📦1223 con 13/13 + 5 mordidas, el de la 📦1222 con 21/21 + 7 mordidas, el de la 📦1221 con 17/17 + 7 mordidas, el propio de la 📦1220 con 36/36 + 9 mordidas, el de la 📦1219 con 52/52 + 13 mordidas, el de la 📦1216 con 47/47 + 21 mordidas, el de la 📦1217 con 32/32 + 8 mordidas, el de la 📦1218 con 16/16 + 5 mordidas, el de la 📦1174 con 63/63 + 14 mordidas, el de la 📦1175 con 45/45 + 17 mordidas y el del seguimiento con 343/343). **Cero regresiones.**

**El commit y el push.** El código de las **nueve rondas** (📦 1216-1224) queda en el **`ea7e7579`** (33 archivos, +6070 / −159), con los nueve tests nuevos del módulo (`test-gestion-humana-seleccion-hora-1216.js`, `test-gestion-humana-seleccion-pruebas-resultado-1217.js`, `test-gestion-humana-seleccion-timeline-orden-1218.js`, `test-gestion-humana-seleccion-apto-automatico-1219.js`, `test-gestion-humana-seleccion-examen-medico-1220.js`, `test-gestion-humana-seleccion-resultados-prueba-1221.js`, `test-gestion-humana-seleccion-informacion-examen-1222.js`, `test-gestion-humana-seleccion-botones-linea-tiempo-1223.js` y `test-gestion-humana-seleccion-scroll-linea-tiempo-1224.js`). El **push** a `origin/Dev-Port` se hizo con la autorización del owner (18-dic-2026). Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app**; Gestión Humana → Selección → abrir un expediente en la etapa Exámenes médicos → "Registrar avance": la zona del examen tiene que aparecer, "Leer el examen" tiene que leer el PDF y "Guardar" sin leer **no tiene que guardar**. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) Lo que quedó de la cola anterior: bumpear versión y release, promover `Dev-Port` a `Dev`, la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas. (4) El chart del Dashboard ("Candidatos por Etapa"): dice "Por contactar" y cuenta el pipeline de contratación, no el flujo de selección — si el owner lo quiere renombrado, se cambia aparte. (5) El filtro "pruebas" de la vista no excluye los "no continúa" (el KPI sí los excluye): hoy no hay ninguno en la base real, pero es una diferencia real si alguno aparece. (6) El registro viejo que ya quedó mal (la entrevista REALIZADA del 17 con la entrevista PROGRAMADA del 18 en "Prueba Prueba", del 📦1214): la bitácora es append-only y **no se reescribe**; si el owner quiere ordenarlo, se decide aparte.

### 📦1221 · Selección: la prueba psicotécnica se consulta con un botón

**Lo que pidió el owner.** *"los datos de la prueba psicotecnica, no quiero que esten visibles todo el tiempo arriba de la linea de tiempo, quiero que agregues un boton al lado del estado "pasa" Prueba Psicotecnica, este boton debe servir para visualizar resultados, y ahi abrira un modal que muestre la informacion que ya muestra arriba."*

**Lo que encontró la medición (contra el código).** `_tarjetaPrueba` pintaba el informe COMPLETO dentro del expediente —las cuatro barras del DISC, las anclas, los metadatos del proveedor, el veredicto y el "por qué"—, encima de la línea de tiempo y en TODOS los expedientes con informe. En el expediente del owner ("Prueba", cédula 1236549871) ese bloque ocupaba la parte más alta de la pantalla y empujaba la línea de tiempo hacia abajo.

**Lo que cambió.** (1) **La tarjeta es una LÍNEA**: título + badge del veredicto (PASA / NO PASA) + el botón **"Ver resultados"** (`data-selg-accion="resultados-prueba"`). (2) **El detalle se mudó al modal**: `_detallePrueba` es ahora el contenido del modal (`ct-modal selg-modal--psico`, con su título `selg-rp-titulo`) y `_modalResultadosPrueba` lo abre; se cierra con la × o con un clic en el fondo. (3) **Sin informe no hay botón**: la tarjeta vacía sigue diciendo "Sin resultado registrado". (4) **El modal es de solo lectura**: cambiar el veredicto sigue siendo el modal "Resultado de pruebas". (5) **El CSS**: `.selg-psico--compacta`, `.selg-psico__acciones` y `.selg-psico--detalle` (al final del archivo, sin tocar las reglas viejas).

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261218-sel1221` (el sello final de la tanda es `?v=GH-20261218-sel1222`, porque cada ronda nueva lo reapunta), y los **8 checks de sello** de las rondas 📦1203-📦1212 se re-apuntaron (§7.3).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-resultados-prueba-1221.js`: **17/17 checks + 7 mordidas** (7 muerden, 0 vacías). Sus mordidas revierten cada arreglo (la tarjeta vuelve a pintar el informe completo, el botón no está, el modal no se abre, el modal no se cierra, el botón aparece sin informe, la línea se parte...) y el test se cae en las 7. La mordida "el modal no se cierra" se **re-apuntó** con un ayudante (`colaModal(cierre)`), porque con el modal nuevo el mismo ancla de cierre aparece en más de un modal (§7.3). Los tests del módulo de Selección quedan en verde: la corrida final, con los dos tests nuevos de la tanda, deja **24 tests, 0 con fallos**.

**Mirado en pantalla.** Maqueta local (puerto 8753) con el CSS y el JS reales de la vista: (1) en el expediente del owner la tarjeta quedó en **"Prueba psicotécnica · PASA · Ver resultados"** — sin barras DISC y sin el "Por qué" a la vista; (2) el modal **"Resultado de la prueba psicotécnica"** devuelve las 4 barras (D 10, I 95, S 90, C 93), las 3 anclas registradas ("El informe trae 8 anclas; se registran las 3 de mayor puntaje"), los metadatos (informe del 18/12/2026, perfil laboral, dominantes S y C, patrón Perfeccionista, experiencia 6 años, fase Aspiración), el veredicto ("0 criterio(s) sin cumplir") y el "Por qué"; (3) el modal se cierra con la × y con un clic en el fondo.

**Batería global.** **254 tests, 250 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **26 tests del módulo de Selección** quedan en verde (el propio de la 📦1224 con 21/21 + 16 mordidas, el propio de la 📦1223 con 13/13 + 5 mordidas, el de la 📦1222 con 21/21 + 7 mordidas, el de la 📦1221 con 17/17 + 7 mordidas, el propio de la 📦1220 con 36/36 + 9 mordidas, el de la 📦1219 con 52/52 + 13 mordidas, el de la 📦1216 con 47/47 + 21 mordidas, el de la 📦1217 con 32/32 + 8 mordidas, el de la 📦1218 con 16/16 + 5 mordidas, el de la 📦1174 con 63/63 + 14 mordidas, el de la 📦1175 con 45/45 + 17 mordidas y el del seguimiento con 343/343). **Cero regresiones.**

**El commit y el push.** El código de las **nueve rondas** (📦 1216-1224) va en el **mismo commit** que las anteriores: el **`ea7e7579`** (33 archivos, +6070 / −159), con los nueve tests nuevos del módulo (los cinco de las rondas 📦1216-1220 más `test-gestion-humana-seleccion-resultados-prueba-1221.js`, `test-gestion-humana-seleccion-informacion-examen-1222.js`, `test-gestion-humana-seleccion-botones-linea-tiempo-1223.js` y `test-gestion-humana-seleccion-scroll-linea-tiempo-1224.js`). El **push** a `origin/Dev-Port` se hizo con la autorización del owner (18-dic-2026). Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app**; Gestión Humana → Selección → abrir el expediente de un activo con prueba psicotécnica: la tarjeta tiene que quedar en una línea con el botón "Ver resultados" y el modal tiene que devolver el DISC, las anclas, los metadatos y el veredicto. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) Lo que quedó de la cola anterior: bumpear versión y release, promover `Dev-Port` a `Dev`, la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas. (4) El chart del Dashboard ("Candidatos por Etapa"): dice "Por contactar" y cuenta el pipeline de contratación, no el flujo de selección — si el owner lo quiere renombrado, se cambia aparte. (5) El filtro "pruebas" de la vista no excluye los "no continúa" (el KPI sí los excluye): hoy no hay ninguno en la base real, pero es una diferencia real si alguno aparece. (6) El registro viejo que ya quedó mal (la entrevista REALIZADA del 17 con la entrevista PROGRAMADA del 18 en "Prueba Prueba", del 📦1214): la bitácora es append-only y **no se reescribe**; si el owner quiere ordenarlo, se decide aparte.

### 📦1222 · Selección: la información médica del examen se muestra con un botón

**Lo que pidió el owner.** *"asi mismo quiero que coloques un boton para que ahi nos pueda mostrar la informacion relevante, recomendaciones medicas, restricciones examenes realizados etc."* (junto al examen, en el expediente de Selección).

**Lo que encontró la medición (contra el código).** La 📦1220 guardaba la EVIDENCIA del documento (tipo, archivo, cédula, nombre, cargo, fecha, concepto y el momento de la lectura) pero NO lo que el documento DICE: para ver las recomendaciones había que volver a leer el PDF —y el archivo puede no estar donde estaba—. Además, con el PDF real del owner, los DOS extractores sabían cosas distintas: el del certificado de aptitud daba las recomendaciones, la IPS y el evaluador; el de la remisión daba los exámenes, las restricciones y los conceptos. El extractor que no sabía algo se descartaba, y el modal iba a mostrar medio documento.

**Lo que cambió.** (1) **La evidencia guarda la información del documento**: `_validarExamenMedico` guarda las recomendaciones, las restricciones, los exámenes realizados, los conceptos (altura, espacios confinados, manipulación de alimentos), el SVE, la IPS, el tipo de evaluación, el evaluador, la empresa usuaria y el momento de la lectura. (2) **Los dos extractores aportan su parte**: `_clasificarDocumentoMedico` junta el certificado (recomendaciones, IPS, evaluador) con lo que solo lee la remisión (exámenes, restricciones, conceptos); el TIPO del documento lo decide el que tiene los datos críticos (el certificado primero, como en la 📦1220). (3) **Los extractores se ajustaron de forma mínima y aditiva**: en `utils/remisionUtils.js` el bloque de recomendaciones ahora corta en `RESTRICCIONES LABORALES` y se agregó el lector de restricciones; en `main/evaluaciones-medicas-bridge.js` el bloque de recomendaciones corta también en `RESTRICCIONES`. Sin eso, el modal iba a mostrar "NINGUNO" con un documento que decía lo contrario. (4) **La vista**: la línea del examen lleva el botón **"Ver información"** (`data-selg-accion="examen-medico"`), que abre `_modalExamenMedico` con los bloques "El documento", "Recomendaciones", "Restricciones", "Exámenes realizados" y "Conceptos". (5) **"NINGUNO" en los conceptos se oculta** (es la ausencia del dato) y en las restricciones se muestra (es información: "sin restricciones"). (6) **Una evidencia vieja se muestra y se avisa**: el modal dice que hay que volver a leer el examen (no inventa datos). (7) **El CSS**: `.selg-exmed-bloque`, `.selg-exmed-bloque__t`, `.selg-exmed-fila` y `.selg-exmed-fila__k/__v`.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261218-sel1222` (el sello final de la tanda), y los **8 checks de sello** de las rondas 📦1203-📦1212 se re-apuntaron (§7.3).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-informacion-examen-1222.js`: **21/21 checks + 7 mordidas** (7 muerden, 0 vacías), con la muestra = el texto REAL del PDF del owner recortado (las recomendaciones con su lista de viñetas, las restricciones, los exámenes y el SVE). Sus mordidas revierten cada arreglo (la evidencia no guarda la información, el botón no está, el modal no se abre, los conceptos "NINGUNO" se muestran, la evidencia vieja se muestra sin aviso...) y el test se cae en las 7. Los tests de los módulos tocados se corrieron **con Electron**: `test-evaluaciones-medicas-empresa-1160` 46/46, `test-evaluaciones-medicas-certificado-1159` 59/59, `test-remisiones-extractor-1164` 33/33, `test-remisiones-ficha-1165` 30/30 y `test-remisiones-v2` 77/77 — **sin regresiones**. Los **24 tests del módulo de Selección** quedan en verde (0 con fallos).

**Mirado en pantalla.** Maqueta local (puerto 8753) con el CSS y el JS reales de la vista, el **bridge real contra una copia de la base real** y el **PDF real del owner** ("DUQUE OROZCO HANS RAQUEL.pdf"): (1) el modal "Registrar avance" de la etapa "5 · Exámenes médicos" muestra la zona emergente con el botón "Leer el examen"; (2) al leerlo, el puente devuelve el certificado con la información nueva (`tipoEvaluacion Preingreso`, `ips COMFAMILIAR ATLANTICO`, `empleador ASEPLUS CARIBE S.A.S`, `recomendaciones`, `restricciones NINGUNO`, `examenes`, `sve`, los tres conceptos y `leidoEn`) y sale el aviso rojo de cédula que no coincide; (3) al guardar, la etapa queda con la evidencia completa y la tarjeta pasa al **"Paso 6 de 6 · Contratado"**; (4) en el expediente, la línea del examen muestra **"EXAMEN LEÍDO · Certificado de aptitud · 2026-11-24 · APTO · Ver información"**, y el modal **"Examen médico"** muestra los cinco bloques con los datos reales: "El documento" (archivo, fecha 24/11/2026, concepto APTO, evaluación Preingreso, IPS COMFAMILIAR ATLANTICO, evaluador ASEPLUS CARIBE S.A.S), "Recomendaciones" (el texto completo de la sección 4 del PDF), "Restricciones" (NINGUNO), "Exámenes realizados" (osteomuscular de ingreso, visiometría, audiometría, espirometría, electrocardiografía y patología de refracción) y "Conceptos" (solo "Incluir SVE: EPS PARA CORRECCIÓN VISUAL PARA LABORAL": los "NINGUNO" se ocultan). La **base real no se tocó**: todo se escribió en la copia.

**Batería global.** **254 tests, 250 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **26 tests del módulo de Selección** quedan en verde (el propio de la 📦1224 con 21/21 + 16 mordidas, el propio de la 📦1223 con 13/13 + 5 mordidas, el de la 📦1222 con 21/21 + 7 mordidas, el de la 📦1221 con 17/17 + 7 mordidas, el propio de la 📦1220 con 36/36 + 9 mordidas, el de la 📦1219 con 52/52 + 13 mordidas, el de la 📦1216 con 47/47 + 21 mordidas, el de la 📦1217 con 32/32 + 8 mordidas, el de la 📦1218 con 16/16 + 5 mordidas, el de la 📦1174 con 63/63 + 14 mordidas, el de la 📦1175 con 45/45 + 17 mordidas y el del seguimiento con 343/343). **Cero regresiones.**

**El commit y el push.** El código de las **nueve rondas** (📦 1216-1224) queda en el **`ea7e7579`** (33 archivos, +6070 / −159), con los nueve tests nuevos del módulo (los cinco de las rondas 📦1216-1220 más `test-gestion-humana-seleccion-resultados-prueba-1221.js`, `test-gestion-humana-seleccion-informacion-examen-1222.js`, `test-gestion-humana-seleccion-botones-linea-tiempo-1223.js` y `test-gestion-humana-seleccion-scroll-linea-tiempo-1224.js`). El **push** a `origin/Dev-Port` se hizo con la autorización del owner (18-dic-2026). Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app**; Gestión Humana → Selección → abrir el expediente de un activo con examen leído → "Ver información": el modal tiene que mostrar el documento, las recomendaciones, las restricciones, los exámenes realizados y los conceptos; y si el examen se registró antes de esta tanda, tiene que salir el aviso de que hay que volver a leerlo. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) Lo que quedó de la cola anterior: bumpear versión y release, promover `Dev-Port` a `Dev`, la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas. (4) El chart del Dashboard ("Candidatos por Etapa"): dice "Por contactar" y cuenta el pipeline de contratación, no el flujo de selección — si el owner lo quiere renombrado, se cambia aparte. (5) El filtro "pruebas" de la vista no excluye los "no continúa" (el KPI sí los excluye): hoy no hay ninguno en la base real, pero es una diferencia real si alguno aparece. (6) El registro viejo que ya quedó mal (la entrevista REALIZADA del 17 con la entrevista PROGRAMADA del 18 en "Prueba Prueba", del 📦1214): la bitácora es append-only y **no se reescribe**; si el owner quiere ordenarlo, se decide aparte. (7) **El informe de la prueba psicotécnica ya no está siempre a la vista** (📦1221): el detalle (DISC, anclas, "por qué") vive en el modal "Resultado de la prueba psicotécnica"; el veredicto se sigue cambiando en el modal "Resultado de pruebas".

### 📦1223 · Selección: los botones van dentro de la línea de tiempo

**Lo que pidió el owner.** Con una imagen del expediente: *"entendiste pero no como queria, los botones deben estar dentro de la linea de tiempo como te lo indico en la imagen"*. En la imagen, el "Ver resultados" y el "Ver información" estaban en las dos tarjetas de arriba (la de la prueba psicotécnica y la del "EXAMEN LEÍDO"), con una **X** encima, y dos flechas apuntaban a las líneas de la línea de tiempo: la de **"Prueba psicotécnica"** y la del **examen REALIZADO**.

**Lo que encontró la medición (contra el código).** El expediente tenía **DOS lugares para el mismo dato**: la tarjeta de arriba (con el veredicto y el botón) y el evento de la línea de tiempo (con el veredicto y la descripción). Los botones habían quedado en el primero, así que el dato se veía dos veces y el botón en el lugar que no era.

**Lo que cambió.** (1) **Las dos tarjetas de arriba se van**: `_tarjetaPrueba` y `_lineaExamenMedico` se eliminaron del expediente (y con ellas su CSS: `.selg-psico--compacta`, `.selg-psico__acciones`, `.selg-psico--vacia`, `.selg-psico__vacia`, `.selg-exmed-line` y `.selg-exmed-line__t`). (2) **El botón vive en la línea**: `_timeline` mete las acciones DENTRO del cuerpo del evento (`<span class="selg-tl__acciones">`): "Ver resultados" en la línea `prueba_psico` y "Ver información" en la línea del examen. (3) **El botón del examen va en la línea que corresponde**: en el evento **REALIZADO** (el que cerró la etapa con la lectura) y **una sola vez** —una bandera en la línea de tiempo—, no en el PROGRAMADO. (4) **Sin dato no hay botón**: sin `pruebaPsico` no hay "Ver resultados" y sin evidencia en la etapa no hay "Ver información". (5) **El CSS**: `.selg-tl__body .selg-tl__acciones` (el botón pegado a su línea, con su propio margen).

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261218-sel1223`, y los **8 checks de sello** de las rondas 📦1203-📦1212 se re-apuntaron (§7.3).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-botones-linea-tiempo-1223.js`: **13/13 checks + 5 mordidas** (5 muerden, 0 vacías): que arriba del expediente no hay tarjetas, que el botón de resultados está en la línea de la prueba psicotécnica, que el de información está en la línea del examen REALIZADO (una sola vez y no en la PROGRAMADA), que los dos siguen abriendo su modal y que sin el dato no hay botón. Los tests que afirmaban el lugar del botón se **re-apuntaron sin borrar checks** (§7.3): el de la 📦1174 (el check 28 afirmaba la tarjeta), el de la 📦1220 (el check 36 afirmaba la línea del "EXAMEN LEÍDO"), el de la 📦1221 (los checks 3, 4, 5, 6, 7, 16 y 17, y las mordidas 1 y 2) y el de la 📦1222 (el check 14 y la mordida del botón). Los **26 tests del módulo de Selección** quedan en verde (0 con fallos).

**Mirado en pantalla.** Maqueta local (puerto 8753) con el CSS y el JS reales de la vista: (1) en el expediente del owner ("Prueba") **arriba ya no hay tarjetas**: el expediente pasa del contacto al teléfono y a la línea de tiempo; (2) la línea **"20-12 · 12:00 · Exámenes médicos ocupacionales · REALIZADO"** lleva el botón **"Ver información"**, y la línea **"18-12 · Prueba psicotécnica · PASA"** lleva el **"Ver resultados"**; (3) la línea del examen PROGRAMADO ("20-12 · 09:00") **no** lleva botón; (4) el "Ver información" abre el modal con el documento, las recomendaciones, las restricciones, los exámenes y los conceptos (y con el aviso de "volver a leerlo" en el examen que se registró antes de la 📦1222).

**Batería global.** **254 tests, 250 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **26 tests del módulo de Selección** quedan en verde (el propio de la 📦1224 con 21/21 + 16 mordidas, el propio de la 📦1223 con 13/13 + 5 mordidas, el de la 📦1222 con 21/21 + 7 mordidas, el de la 📦1221 con 17/17 + 7 mordidas, el propio de la 📦1220 con 36/36 + 9 mordidas, el de la 📦1219 con 52/52 + 13 mordidas, el de la 📦1216 con 47/47 + 21 mordidas, el de la 📦1217 con 32/32 + 8 mordidas, el de la 📦1218 con 16/16 + 5 mordidas, el de la 📦1174 con 63/63 + 14 mordidas, el de la 📦1175 con 45/45 + 17 mordidas y el del seguimiento con 343/343). **Cero regresiones.**

**El commit y el push.** El código de las **nueve rondas** (📦 1216-1224) queda en el **`ea7e7579`** (33 archivos, +6070 / −159), con los nueve tests nuevos del módulo (los cinco de las rondas 📦1216-1220 más `test-gestion-humana-seleccion-resultados-prueba-1221.js`, `test-gestion-humana-seleccion-informacion-examen-1222.js`, `test-gestion-humana-seleccion-botones-linea-tiempo-1223.js` y `test-gestion-humana-seleccion-scroll-linea-tiempo-1224.js`). El **push** a `origin/Dev-Port` se hizo con la autorización del owner (18-dic-2026). Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app**; Gestión Humana → Selección → abrir el expediente de un activo con informe psicotécnico y con examen leído: la tarjeta de arriba **no** tiene que estar, el botón "Ver resultados" tiene que estar en la línea de la prueba psicotécnica y el "Ver información" en la línea del examen REALIZADO (no en la PROGRAMADA). (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) Lo que quedó de la cola anterior: bumpear versión y release, promover `Dev-Port` a `Dev`, la **"P"** de la fila "Contratistas y Proveedores" del Excel del cliente, las carpetas vacías basura, el `--kair-muted` global, el input de archivo sin estilo en Comunicación (`#cm-preview-files`) y los 18 `<button>` sin reset de otras vistas. (4) El chart del Dashboard ("Candidatos por Etapa"): dice "Por contactar" y cuenta el pipeline de contratación, no el flujo de selección — si el owner lo quiere renombrado, se cambia aparte. (5) El filtro "pruebas" de la vista no excluye los "no continúa" (el KPI sí los excluye): hoy no hay ninguno en la base real, pero es una diferencia real si alguno aparece. (6) El registro viejo que ya quedó mal (la entrevista REALIZADA del 17 con la entrevista PROGRAMADA del 18 en "Prueba Prueba", del 📦1214): la bitácora es append-only y **no se reescribe**; si el owner quiere ordenarlo, se decide aparte. (7) **La imagen del owner es la especificación**: en la 📦1223 se movieron los botones a la línea de tiempo; si vuelve a moverlos, es otra ronda.

### 📦1224 · Selección: la línea de tiempo del expediente se desplaza

**Lo que pidió el owner.** Con una imagen del expediente: *"debemos agregar una barra de desplazamiento para tener desplazamiento vertical en la linea de tiempo ya que al crecer los procesos se queda pequeño el modal en alto para la informacion que se va sumando"*. El expediente crece con cada etapa y lo que se suma ya no cabe; el scroll era del overlay entero, no de la línea de tiempo.

**Lo que encontró la medición (contra el código).** La tarjeta del expediente (`.selg-exp__inner`) era `display:block` **sin tope de altura**, el cuerpo (`.selg-det`) no era una columna flexible y la línea de tiempo (`.selg-tl`) no declaraba ningún scroller. El expediente crecía para siempre y el modal se salía de la pantalla.

**Lo que cambió.** (1) **La tarjeta es una columna acotada**: `.selg-exp__inner` pasa a `display:flex; flex-direction:column` con `max-height: calc(100vh - (2 * var(--selg-sp-5)))`. (2) **El cuerpo es una columna flexible**: `.selg-det` con `flex:1 1 auto` y `min-height:0` — sin ese `min-height:0` NO hay scroll. (3) **Lo que NO es la línea de tiempo no se encoge**: `.selg-det > * { flex-shrink: 0 }`, así que la cabecera, los puntos de avance, el contacto, las acciones y la observación se ven **completos**. (4) **La línea de tiempo scrollea por dentro**: `.selg-det > .selg-tl` con `flex:1 1 auto`, `min-height:0`, `overflow-y:auto`, `overflow-x:hidden` y `scrollbar-gutter:stable` (la barra no mueve el contenido cuando aparece). (5) **En el drawer angosto** (≤1023px) la tarjeta usa `max-height:100vh`. (6) **La barra hereda el estilo global de la app** (`scrollbar-width:thin` y `scrollbar-color` con los tokens `--kair-scrollbar-thumb` / `--kair-scrollbar-track`, 📦886): no se escribe ninguna regla `::-webkit-scrollbar` en el módulo. Es el mismo patrón de la tabla de la 📦1208. En el CSS nada más se tocó: los botones de la 📦1223 siguen donde están.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261218-sel1224`, y los **8 checks de sello** de las rondas 📦1203-📦1212 se re-apuntaron (§7.3).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-scroll-linea-tiempo-1224.js`: **21/21 checks + 16 mordidas** (16 muerden, 0 vacías): que la tarjeta es una columna con tope de alto, que el cuerpo se puede encoger, que lo que no es la línea de tiempo no se encoge, que la línea scrollea en vertical y no en horizontal, que puede encogerse (sin `min-height:0` no hay scroll), que en el drawer angosto la tarjeta ocupa toda la pantalla y que la línea de tiempo se monta DENTRO del cuerpo del expediente. Dos mordidas no mordieron en la primera pasada (una usaba un ancla que aparece dos veces en el CSS y otra buscaba una frase más general que la que la mordida cambiaba): se apuntaron a las frases exactas (§7.3). Los **26 tests del módulo de Selección** quedan en verde (0 con fallos).

**Mirado en pantalla.** Maqueta local (puerto 8753) con el CSS y el JS reales de la vista, medido en el navegador: (1) la tarjeta del expediente queda **acotada** (670 px de alto, con `max-height` de 672 px = 100vh − 48 px) y **no desborda** (`scrollHeight` = `clientHeight`); (2) la línea de tiempo tiene **261 px visibles y 700 px de contenido**, así que la barra aparece (10 px de ancho) y el recorrido máximo es de 439 px; (3) al desplazar la línea de tiempo, **el overlay entero no se mueve** (`scrollTop` del overlay: 0 → 0): lo único que se recorre es lo que se está sumando; (4) la cabecera, el contacto, los botones de acción y la observación se ven **completos**; (5) en el CSSOM, la regla del drawer angosto queda `max-height: 100vh`.

**Batería global.** **254 tests, 250 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **26 tests del módulo de Selección** quedan en verde (el propio de la 📦1224 con 21/21 + 16 mordidas, el propio de la 📦1223 con 13/13 + 5 mordidas, el de la 📦1222 con 21/21 + 7 mordidas, el de la 📦1221 con 17/17 + 7 mordidas, el propio de la 📦1220 con 36/36 + 9 mordidas, el de la 📦1219 con 52/52 + 13 mordidas, el de la 📦1216 con 47/47 + 21 mordidas, el de la 📦1217 con 32/32 + 8 mordidas, el de la 📦1218 con 16/16 + 5 mordidas, el de la 📦1174 con 63/63 + 14 mordidas, el de la 📦1175 con 45/45 + 17 mordidas y el del seguimiento con 343/343). **Cero regresiones.**

**El commit y el push.** El código de las **nueve rondas** (📦 1216-1224) queda en el **`ea7e7579`** (33 archivos, +6070 / −159), con los nueve tests nuevos del módulo (los cinco de las rondas 📦1216-📦1220 más `test-gestion-humana-seleccion-resultados-prueba-1221.js`, `test-gestion-humana-seleccion-informacion-examen-1222.js`, `test-gestion-humana-seleccion-botones-linea-tiempo-1223.js` y `test-gestion-humana-seleccion-scroll-linea-tiempo-1224.js`). El **push** a `origin/Dev-Port` se hizo con la autorización del owner (18-dic-2026). Los documentos van en el commit de documentación, que se pushea encima (§5.47: una anotación no cita su propio hash).

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app**; Gestión Humana → Selección → abrir el expediente de un activo con muchas etapas: la línea de tiempo tiene que tener **su propia barra** y el expediente **no tiene que crecer**; la cabecera, el contacto, las acciones y la observación tienen que verse completos. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1225 · Selección: el tablero refleja el avance como la tabla

**Lo que pidió el owner.** Con dos capturas, la del modo Tabla y la del modo Tablero: *"ahora necesito que asi mismo como se ve el avance en modo tabla tambien debe verse el avance en modo tablero, actualmente no lo muestra o lo refleja, revisa y ajustalo para que en modo tablero tambien se mueva solo y refleje el avance"*.

**Lo que encontró la medición (contra el código).** (1) La tarjeta del tablero pintaba los puntos con `_puntosAvance(a, true)`: ese `true` QUITA el texto del paso ("Paso 6 de 6 · Contratado"), que es justo lo que en la tabla sí se ve; además la tarjeta lo envolvía en un segundo `<span class="selg-dots">` (los puntos quedaban anidados dos veces). (2) Los filtros (búsqueda, cargo, estado, el chip de estado y limpiar filtros) llamaban a `_renderTabla()` y **no** a `_renderTablero()`: el tablero sí usa `_visibles()` (o sea que filtra), pero no se repintaba, así que en modo tablero el filtro se veía como si no existiera.

**Lo que cambió.** (1) **`_puntosAvance(a, sinEtiqueta, claseExtra)`**: la clase extra va en el MISMO elemento (se acabó el doble anidamiento) y el tablero deja de pedir la versión sin etiqueta. (2) **La tarjeta del tablero muestra los puntos Y el texto del paso**, igual que la tabla. (3) **El CSS pone el texto DEBAJO de los puntos** (`flex-basis: 100%` y `white-space: normal`) porque las tarjetas son angostas: una etiqueta que no cabe se parte, no se esconde. (4) **Los filtros repintan los dos paneles**. En el puente y en la base de datos no se tocó nada.

**Sellos.** Los tres activos de la vista (CSS, JS y HTML) suben a `?v=GH-20261218-sel1225`, y los **8 checks de sello** de las rondas 📦1203-📦1212 se re-apuntaron (§7.3).

**Re-apunte.** El check 14 del test de la 📦1212 afirmaba que el tablero usaba los puntos "sin la etiqueta de la tabla": el owner pidió lo contrario, así que el check se re-apunta al comportamiento nuevo (sin borrar checks, §7.3).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-avance-tablero-1225.js`: **18/18 checks + 12 mordidas** (12 muerden, 0 vacías): que la tarjeta pida el avance con la etiqueta, que no haya doble anidamiento, que la clase extra vaya en el mismo elemento, que la tabla y el expediente no pierdan su texto, que los seis filtros repinten el tablero y que el CSS ponga el texto del paso debajo de los puntos. Los **27 tests del módulo de Selección** quedan en verde (0 con fallos).

**Mirado en pantalla.** Maqueta local (puerto 8753) con el CSS y el JS reales de la vista: (1) las **198 tarjetas** del tablero muestran los 6 puntos **y** el texto del paso ("Paso 2 de 6 · Entrevista", "Paso 3 de 6 · Pruebas", "Paso 4 de 6 · Definir apto"); (2) al registrar un avance desde el expediente (Entrevista → Realizado) la tarjeta **se movió sola** de la columna "2 · Entrevista" a la "3 · Pruebas" (la columna pasó de 77 a 76 y la 3 subió a 16) y su etiqueta pasó a "Paso 3 de 6 · Pruebas", con los puntos ✓✓3 4 5 6; (3) escribir en el buscador ahora **filtra el tablero en vivo** (198 tarjetas → 1). Todo contra una **copia** de la base real.

**Batería global.** **255 tests, 251 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **27 tests del módulo de Selección** quedan en verde (el propio de la 📦1225 con 18/18 + 12 mordidas, el propio de la 📦1224 con 21/21 + 16 mordidas, el propio de la 📦1223 con 13/13 + 5 mordidas, el de la 📦1222 con 21/21 + 7 mordidas, el de la 📦1221 con 17/17 + 7 mordidas, el propio de la 📦1220 con 36/36 + 9 mordidas, el de la 📦1219 con 52/52 + 13 mordidas, el de la 📦1216 con 47/47 + 21 mordidas, el de la 📦1217 con 32/32 + 8 mordidas, el de la 📦1218 con 16/16 + 5 mordidas, el de la 📦1174 con 63/63 + 14 mordidas, el de la 📦1175 con 45/45 + 17 mordidas y el del seguimiento con 343/343). **Cero regresiones.**

**El commit y el push.** El owner autorizó el commit y el push (18-dic-2026): el commit de código es **`356dd610`** (14 archivos, +375 / −29) y el de documentación va encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` publica los dos.

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app**; Gestión Humana → Selección → pasar al modo Tablero: cada tarjeta tiene que decir en qué paso va ("Paso 3 de 6 · Pruebas"), registrar un avance tiene que mover la tarjeta sola y escribir en el buscador tiene que filtrar el tablero. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1226 · Selección: al cerrar "Contratado" el proceso arranca en Contratación

**Lo que pidió el owner.** Con la captura de la pestaña "Contratación" vacía ("TOTAL PROCESOS 0", "No hay procesos en esta etapa"): *"perfecto, ahora necesitamos que cuando el proceso de elesion quede completado en contratado conecte con contratación e inicie para proseguir en esta seccion"*. El owner confirmó las dos decisiones que faltaban: el proceso **se crea solo** (con los datos que hay, sin botón ni formulario previo) y **arranca en el paso 1 · Memo / Correo**.

**Lo que encontró la medición (contra el código).** (1) La vista "Contratación" filtra su lista con `_scopeFilter` y se quedaba SOLO con las etapas 4 a 6: esa regla nació cuando la vista "Selección" era una SUBCLASE que pintaba el pipeline de contratación y, desde el 📦1152 (ST-09), "Selección" es el tablero de candidatos y ya **no** muestra el pipeline — un proceso en el paso 1 quedaba invisible en las DOS pantallas (en la base real había uno en el paso 1, y el owner veía "TOTAL PROCESOS 0"). (2) Ningún puente conectaba el cierre de la etapa "Contratado" con `contrataciones`: la etapa 6 se cerraba y el proceso se quedaba en el tablero, sin proceso de contratación. (3) Las dos tablas usan llaves de empresa DISTINTAS: Selección guarda `empresa_id` = "22.0" y Contratación guarda `empresa` = "Aseplus" — sin traducirla, el proceso caería en una empresa que nadie ve. (4) `contrataciones` no tenía columna para saber de qué proceso de selección venía: no había costura ni idempotencia.

**Lo que cambió.** (1) **Esquema** (`main/gestion-humana-schema-sql.js`): la columna `sel_aspirante_id TEXT` en el `CREATE TABLE contrataciones`, la migración idempotente `ALTER TABLE contrataciones ADD COLUMN sel_aspirante_id TEXT;` y el índice `idx_contrataciones_sel`; `EXPECTED_INDEXES` 59 → 60. (2) **Puente** (`main/seleccion-seguimiento-bridge.js`): `_iniciarContratacion(a, fechaIso)` crea el proceso (paso 1, `en_proceso`, `memo_recibido` 0, idempotente por `sel_aspirante_id`, no duplica si la cédula ya es un trabajador activo, "SIN CARGO" si no hay cargo, salario/sede/usuaria NULL y `fecha_ingreso` = la fecha REAL del hecho), `_companyKeyDe` traduce la llave de empresa, `_fechaIngresoIso` la deja a mediodía local y `_anexarContrataciones(lista)` pega los datos en una sola consulta; el enganche está en `_handlerRegistrarAvance`, cuando la etapa es `contratacion` y el estado `realizado`, y la respuesta trae `contratacion: { creada, yaExistia, contratacionId, pasoActual, motivo, mensaje }`. (3) **Vista Selección**: la línea de tiempo de la etapa "Contratado" muestra el botón **"Ver en Contratación"** (`data-selg-accion="ver-contratacion"`) y el texto "Proceso de contratación creado · Paso 1/6"; el `_avanzar` avisa *"Contratación iniciada: el proceso ya está en la pestaña Contratación (Paso 1/6 · Memo / Correo)"* y `_irAContratacion()` abre esa pestaña. (4) **Vista Contratación**: `_scopeFilter` ahora muestra TODO el pipeline (`en_proceso` en cualquier paso + `completado`), la card "En proceso" desglosa las 6 etapas (solo las que tienen procesos) y su sub pasó a "las 6 etapas · estado de hoy". (5) **Nada inventado**: `salario`, `sede_id` y `empresa_usuaria` quedan NULL; el nombre **no** se parte (va completo en `nombres` y `apellidos` vacío) porque el archivo del cliente trae "APELLIDO APELLIDO NOMBRE NOMBRE" y partirlo sería adivinar; si la persona ya está en `base_personal`, se usan sus nombres y apellidos de verdad.

**Sellos.** Los tres activos de la vista de Selección (CSS, JS y HTML) suben a `?v=GH-20261218-sel1226` y los de la vista de Contratación a `?v=GH-20261218-ct1226`; los **10 checks de sello** de las rondas anteriores se re-apuntaron (§7.3), y también el check y la mordida del sello de Contratación en `test-gestion-humana-vistas-cards-v2.js`.

**Re-apunte.** En `test-gestion-humana-vistas-cards-v2.js` cambiaron cuatro checks y una mordida: el 2 (los números de la barra, ahora 7/6/1), el 4 ("en proceso" cuenta TODO el pipeline: 6, con el chip "2 memo - 1 contacto - 1 exámenes - 1 firma - 1 afiliación"), el "el cancelado no cuenta en ninguna tarjeta" (el total son 7 y 1 completado), el 7 (el sello de Contratación, `GH-20261218-ct1226`) y la mordida 3 (re-apuntada al filtro nuevo: si vuelve el filtro viejo, el proceso del paso 1 queda invisible). Ningún check se borró (§7.3).

**Verificación.** El test propio `main/test-gestion-humana-seleccion-contratacion-1226.js`: **34/34 checks + 13 mordidas** (13 muerden, 0 vacías). Los **28 tests del módulo de Selección** quedan en verde (0 con fallos) y `test-gestion-humana-vistas-cards-v2.js` queda en **30/30 checks + 10 mordidas** (10 muerden).

**Mirado en pantalla.** Maqueta local (puerto 8754) con el CSS y el JS reales de las dos vistas y el **bridge real contra una COPIA de la base real**, con el candidato de prueba `sel_1226demo` ("DUQUE OROZCO HANS RAQUEL", cédula 9998887776, empresa 22.0): (1) en la vista de Selección, al cerrar la etapa "Contratado" sale el aviso *"Contratación iniciada: el proceso ya está en la pestaña Contratación (Paso 1/6 · Memo / Correo)"* y la línea de tiempo muestra "Contratación [CONTRATADO] / Ver en Contratación / Proceso de contratación creado · Paso 1/6"; (2) el botón "Ver en Contratación" responde (en la maqueta, sin `showSubmoduleContent`, sale el aviso de respaldo); (3) en `/contratacion` aparecen las **dos** fichas: la nueva (Paso 1/6, FECHA INGRESO **18/12/2026**, SALARIO —, TELÉFONO 3216480746, EMPRESA USUARIA —, 17%, "Paso actual: Memo / Correo") y la vieja "Prueba Noviembre", que antes estaba oculta; los KPIs quedan en TOTAL 2, EN PROCESO 2 (chip "2 memo") y COMPLETADOS 0.

**Batería global.** **256 tests, 252 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **28 tests del módulo de Selección** quedan en verde (el propio de la 📦1226 con 34/34 + 13 mordidas, el propio de la 📦1225 con 18/18 + 12 mordidas, el propio de la 📦1224 con 21/21 + 16 mordidas, el propio de la 📦1223 con 13/13 + 5 mordidas, el de la 📦1222 con 21/21 + 7 mordidas, el de la 📦1221 con 17/17 + 7 mordidas, el de la 📦1220 con 36/36 + 9 mordidas, el de la 📦1219 con 52/52 + 13 mordidas, el de la 📦1216 con 47/47 + 21 mordidas, el de la 📦1217 con 32/32 + 8 mordidas, el de la 📦1218 con 16/16 + 5 mordidas, el de la 📦1174 con 63/63 + 14 mordidas, el de la 📦1175 con 45/45 + 17 mordidas y el del seguimiento con 343/343). **Cero regresiones.**

**El commit y el push.** El owner autorizó el commit y el push (18-dic-2026): el commit de código es **`05b0f6cf`** (17 archivos, +947 / −61, con el test propio `test-gestion-humana-seleccion-contratacion-1226.js`) y el de documentación va encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` publica los dos.

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app** (la migración corre al abrir); Gestión Humana → Selección → abrir un expediente en la etapa "Contratado" → "Registrar avance" (Realizado): tiene que salir el aviso de contratación iniciada y la línea de tiempo tiene que mostrar el botón "Ver en Contratación"; después, en la pestaña Contratación, el proceso tiene que estar en el paso "Memo / Correo" (Paso 1/6) y el proceso que ya existía también tiene que verse. (2) **El commit**: se hizo el 18-dic-2026 con la autorización del owner (commit y push). (3) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1227 · Selección → Contratación: la información es la de Selección

**Lo que pidió el owner.** Con dos capturas, la del expediente de Selección (con la etapa "Contratación · CONTRATADO" ya cerrada) y la de la pestaña "Contratación": *"actualmente veo algo, el proceso finalizado si esta detonando e iniciando el proceso de contratación, pero debemos asegurar que la informacíon corresponda igualmente a lo que tiene seelción, ya que no correspondde el nombre el telefono en fin realiza esa revisión"*.

**Lo que encontró la medición (contra el código y contra la base real).** (1) El proceso que el owner vio ("Prueba Noviembre", teléfono 9999999999, ingreso 06/11/2026, $1.800.000) **NO era el suyo**: es una fila vieja del 04-nov-2026 (`sel_aspirante_id` NULL) que hasta la 📦1226 estaba INVISIBLE (el filtro viejo solo dejaba las etapas 4 a 6); al abrir la pestaña "Contratación" apareció y confundió. (2) El proceso del owner ("Prueba", C.C. 987654321, teléfono 3212165383, correo 321@live.com, cargo RH, ingreso 17/12/2026) **NO tenía proceso de Contratación**: su etapa "Contratado" se cerró a las 11:46 del 18-dic, antes de que el puente de la 📦1226 estuviera cargado en la app (el push fue a las 13:07), y la conexión solo nace en el momento en que se registra el avance. (3) La **fecha de ingreso** se tomaba del día en que se cerró la etapa (21/12/2026) y no de la fecha de ingreso del proceso de Selección (17/12/2026, la que la pantalla muestra como "Ingreso"). (4) El **correo** no se copiaba y su columna ni siquiera estaba en el `CREATE TABLE` del repo (aunque la base real sí la tenía: drift). (5) La tarjeta de Contratación **no mostraba la C.C. ni el correo**, así que no se podía confirmar de QUIÉN era el proceso. (6) En `base_personal` no estaba la cédula 987654321: la persona no era trabajador, así que no hubo choque de cédula duplicada.

**Lo que cambió.** (1) **Puente** (`main/seleccion-seguimiento-bridge.js`): `_iniciarContratacion` copia ahora la **fecha de ingreso del proceso** (`a.fechaInicio`), el **correo** y la **EPS / empresa usuaria del examen médico** (si se leyó); el salario y la sede siguen vacíos. (2) **La reparación**: `_conectarContrataciones(lista)` conecta, al listar, los procesos que YA estaban cerrados en "Contratado" y no tienen proceso de Contratación: es idempotente (la costura `sel_aspirante_id` lo dice) y no inventa nada. (3) **Esquema** (`main/gestion-humana-schema-sql.js`): la columna `correo TEXT` se declara en el `CREATE TABLE contrataciones` y lleva su migración idempotente. (4) **Vista de Contratación**: la tarjeta muestra **C.C.** y **Correo** (los seis datos de identidad), y los tres activos de la vista suben a `?v=GH-20261218-ct1227`. (5) **El mapeo**: `_rowToContratacion` lleva el correo a la vista.

**Re-apunte.** El check 14 del test de la 📦1226 (la fecha de ingreso) y dos de sus mordidas se re-apuntaron a la regla nueva (§7.3). Ningún check se borró.

**Verificación.** El test propio nuevo `main/test-gestion-humana-seleccion-contratacion-datos-1227.js`: **27/27 checks + 6 mordidas** (6 muerden, 0 vacías). El de la 📦1226 sigue en **34/34 checks + 13 mordidas** (13 muerden, 0 vacías) y `test-gestion-humana-vistas-cards-v2.js` en **30/30 checks + 10 mordidas** (10 muerden).

**Contra la base real (copia).** Con la base real del owner COPIADA: de **197** aspirantes, **1** tenía la etapa "Contratado" cerrada (`sel_abe27072d4`) y al listar recibió su proceso `ct-9685fb6ee4`: Aseplus · Prueba · 987654321 · 3212165383 · 321@live.com · RH · **ingreso 2026-12-17** · sede NULL · empresa usuaria NULL · EPS COMFAMILIAR ATLANTICO · paso 1 · en_proceso · `sel_aspirante_id` = `sel_abe27072d4`. El log del puente: "1 proceso(s) de contratacion reparados". La **base real no se tocó**.

**Mirado en pantalla.** Maqueta local (puerto 8755) con el CSS y el JS reales de las dos vistas y el **bridge real contra una COPIA de la base real**: en la pestaña "Contratación" aparecen las **dos** fichas — la del owner ("Prueba": Fecha Ingreso **17/12/2026**, Teléfono **3212165383**, C.C. **987654321**, Correo **321@live.com**, Salario —, Empresa Usuaria —, Paso 1/6) y la vieja ("Prueba Noviembre": 06/11/2026, $1.800.000, 9999999999, Comfamiliar)—; los KPIs quedan en TOTAL 2, EN PROCESO 2 (chip "2 memo"), COMPLETADOS 0 e INGRESAN ESTA SEMANA 1.

**Batería global.** **257 tests, 253 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Los **29 tests del módulo de Selección** quedan en verde (el propio de la 📦1227 con 27/27 + 6 mordidas, el propio de la 📦1226 con 34/34 + 13 mordidas, el propio de la 📦1225 con 18/18 + 12 mordidas, el propio de la 📦1224 con 21/21 + 16 mordidas, el propio de la 📦1223 con 13/13 + 5 mordidas, el de la 📦1222 con 21/21 + 7 mordidas, el de la 📦1221 con 17/17 + 7 mordidas, el de la 📦1220 con 36/36 + 9 mordidas, el de la 📦1219 con 52/52 + 13 mordidas, el de la 📦1216 con 47/47 + 21 mordidas, el de la 📦1217 con 32/32 + 8 mordidas, el de la 📦1218 con 16/16 + 5 mordidas, el de la 📦1174 con 63/63 + 14 mordidas, el de la 📦1175 con 45/45 + 17 mordidas y el del seguimiento con 343/343). **Cero regresiones.**

**El commit y el push.** El owner autorizó el commit (18-dic-2026, "ok perfecto"): el commit de código es **`3c8e6c6c`** (8 archivos, +603 / −20, con el test propio `test-gestion-humana-seleccion-contratacion-datos-1227.js`) y el de documentación va encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app** (la migración del correo corre al abrir); Gestión Humana → Selección → abrir un expediente en la etapa "Contratado": tiene que aparecer el botón "Ver en Contratación"; después, en la pestaña Contratación, el proceso del owner tiene que estar en "Memo / Correo" con la fecha 17/12/2026, el teléfono 3212165383, la C.C. 987654321 y el correo 321@live.com. (2) **La fila vieja "Prueba Noviembre"** (cédula y teléfono 9999999999, del 04-nov-2026): es un proceso de prueba que quedó en la base; el owner puede cancelarlo desde la propia pantalla si lo quiere fuera. (3) **El commit**: hecho el 18-dic-2026 con la autorización del owner ("ok perfecto"): el código quedó en el `3c8e6c6c` y los documentos van en el commit de documentación (el push solo con "pushea"). (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.
### 📦1228 · Contratación: la presentación habla el idioma de Selección

**Lo que pidió el owner.** Con dos capturas (la del expediente de la pestaña "Selección" y la del modal de la pestaña "Contratación") y una frase: *"ok perfecto, ahora quiero que me ayudes a modernizar la presentación asi como ya lo tenemos en seleccion, modernizalo utiliza la skyll impeccable"*. Las dos pestañas viven en la MISMA pantalla ("Selección y Contratación"), así que la de Selección es la referencia de la de Contratación.

**Lo que encontró la medición (contra el código).** (1) La vista de Contratación venía de antes del redesign: escribía sus colores a mano (`#174ea6`, `#e9ecef`, `#1a1a2e`, `#d4edda`) y no usaba los tokens del sistema (la isla 1 del PROMPT.md §4), así que el modo oscuro no la alcanzaba; además `#174ea6` y `#28a745` son la paleta vieja (la isla 3, la del calendario). (2) La tarjeta era una rejilla de seis campos con rótulo, más una barra de progreso con el porcentaje ("17%"), mientras la tabla de Selección muestra el avance con seis PUNTOS y el texto del paso. (3) El modal del proceso era una lista de cajas (una por paso) y no un expediente: sin cabecera con avatar, sin avance, sin los datos de contacto en chips y sin línea de tiempo. (4) Los estados vacíos eran cajas punteadas con un guion ("—"), que no dicen nada. (5) Los iconos venían de otra familia (FontAwesome) mientras Selección usa SVG inline. (6) La base compartida (`.ct-modal*`, `.ct-btn*`, `.ct-field*`) vive en el CSS de Contratación y la usan también los modales de Selección: tocarla cambiaría la otra pantalla sin que nadie lo pidiera.

**Lo que cambió.** (1) **La tarjeta** (`_renderEnProcesoCard`): es la de Selección (`.selg-tarjeta`) — avatar con iniciales (se fue el color aleatorio), nombre, cargo · sede, el chip del cargo, el badge "Paso N/6", los seis puntos del avance con su texto ("Paso 1 de 6 · Memo / Correo"), los datos en chips (teléfono, correo, C.C., ingreso, empresa usuaria, salario) y el "Paso actual". La barra de progreso con el porcentaje se fue: los puntos ya dicen el paso. (2) **El detalle** (`_openDetailModal`): es un EXPEDIENTE (`.selg-exp` → `.selg-exp__inner` → `.selg-det`), el mismo esqueleto del expediente de Selección: cabecera con avatar, nombre, chips (cargo, estado, sede) y "Cerrar"; el avance con los seis puntos; los datos de contacto en chips; y los seis pasos como LÍNEA DE TIEMPO (`.selg-tl`) con su punto de estado, su fecha, su título y su badge. El cuerpo scrollea por dentro y el modal no crece con cada paso. (3) **Los estados vacíos**: el de "EN PROCESO" dice de dónde sale el proceso y ofrece "Nueva Contratación"; un período sin contrataciones es una línea, no una caja con un guion. (4) **Los iconos**: SVG inline, los mismos de Selección (copiados al módulo: `_icoTelefono`, `_icoSobre`, `_icoId`, `_icoCalendario`, `_icoEdificio`, `_icoDinero`, `_icoCheck`, `_icoReloj`, `_icoExamen`, `_icoDocumento`, `_icoEscudo`, `_icoChip`, `_icoMas`, `_icoBandeja`, `_icoFlecha`, `_icoBan`, `_icoClip`, `_icoNota`). (5) **El CSS**: todo lo que es de la vista pasó a los tokens de la isla 1 (`--kair-card`, `--kair-line`, `--kair-text-2`, `--kair-blue-soft`…) y el bloque de modo oscuro se quedó solo con lo que sigue en la paleta vieja (la base compartida de los modales y el aviso de cédula duplicada): lo que usa tokens ya se da vuelta solo. (6) **La accesibilidad**: la tarjeta es un `div role="button" tabindex="0"` (NO un `<button>`: lleva enlaces `tel:` y `mailto:` dentro) y se abre con Enter o con Espacio. (7) **El sello**: los tres activos de la vista (CSS, JS y HTML) suben juntos a `GH-20261218-ct1228`.

**Lo que NO se tocó.** La base compartida con la vista de Selección (`.ct-modal*`, `.ct-btn*`, `.ct-field*`) ni el modal "Nueva Contratación": siguen con su estilo propio, que es el de todos los modales del módulo. La vista de Selección tampoco se tocó (ni su CSS ni su JS).

**Re-apunte.** El check 4 y el check 5 del test de la 📦1227 (la C.C. y el correo en la tarjeta) y sus dos mordidas se re-apuntaron al markup nuevo (los datos van en chips, no en rótulos), y el check 7 del `test-gestion-humana-vistas-cards-v2.js` (el sello de las dos vistas) se re-apuntó a `ct1228`. Ningún check se borró (§7.3).

**Verificación.** El test propio nuevo `main/test-gestion-humana-contratacion-presentacion-1228.js`: **32/32 checks + 8 mordidas** (8 muerden, 0 vacías). El de la 📦1227 sigue en **27/27 + 6 mordidas** (6 muerden), el de la 📦1226 en **34/34 + 13 mordidas**, el `test-gestion-humana-vistas-cards-v2.js` en **30/30 + 10 mordidas** y el `test-gestion-humana-costura.js` en **16/16 + 8 mordidas**.

**Mirado en pantalla.** Maqueta local (puerto 8756) con el CSS y el JS reales de las dos vistas y el **bridge real contra una COPIA de la base real**: la tarjeta del owner muestra sus datos (teléfono 3212165383, correo 321@live.com, C.C. 987654321, Ingreso 17/12/2026 y "Paso 1 de 6 · Memo / Correo"), el detalle se abre como expediente (cabecera con avatar, avance, chips de contacto y la línea de tiempo con los seis pasos) y los períodos sin contrataciones son una línea. Sin errores en la consola.

**Batería global.** **258 tests, 254 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Ninguno de los 4 menciona "contratación" en su código. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`.

**El commit y el push.** El owner autorizó el commit (18-dic-2026, "dale, commitea"): el commit de código es **`bd96fa63`** (6 archivos, +930 / −526, con el test propio `test-gestion-humana-contratacion-presentacion-1228.js`) y el de documentación va encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app**; Gestión Humana → Contratación: la ficha del owner tiene que verse con el avatar, los puntos del avance y los seis datos en chips, y al abrirla tiene que salir el expediente (cabecera, avance, contacto y la línea de tiempo con los 6 pasos); la pestaña "Selección" tiene que seguir viéndose igual (no se tocó su CSS). (2) **El push**: el código está en `bd96fa63` y los documentos van en el commit de documentación; el push a `origin/Dev-Port` solo con "pushea". (3) **La fila vieja "Prueba Noviembre"** (cédula y teléfono 9999999999, del 04-nov-2026): es un proceso de prueba que quedó en la base; el owner puede cancelarlo desde la propia pantalla si lo quiere fuera. (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1229 · ARL Colmena: conectar con la ARL y bajar el Excel de accidentes

**Lo que pidió el owner.** *"yo tengo el usuario y clave para ingresar a la plataforma... agregar un modal que solicite los datos de usuario y clave para que los tome directamente desde la interfaz antes de buscar el excel que se necesita"*.

**Lo que encontró la medición (contra el portal real de Colmena).** (1) La ARL Colmena **NO tiene API pública** para empresas afiliadas (el camino oficial es un convenio comercial con Sabentis, la casa detrás de Colmena Gestión). (2) El portal de clientes está **detrás de Imperva**: responde 307 y pone las cookies `incap_ses`, así que un cliente HTTP desnudo no entra ni al index. (3) El login es **Azure AD B2C** (OAuth 2.0 + PKCE, política `b2c_1a_col_signintotp`): el formulario lo arma el JavaScript de la página (en el HTML solo sale `input#rememberMe`) y el nombre de la política dice que puede haber segundo factor. (4) El portal sirve su aplicación web por detrás: su API existe (la usa la SPA), pero desde fuera no se puede leer ni el bundle, así que **el endpoint del export hay que MEDIRLO** dentro de una sesión real, no adivinarlo.

**Lo que cambió.** (1) **NUEVO** `main/arl-credentials.js`: las credenciales de la ARL se cifran con `safeStorage` (DPAPI) en `arl-credentials.enc`, derivados del `configPath` como `auth-credentials.js`; **nunca** en la base, ni en `localStorage`, ni en un log; y si `safeStorage` no está disponible, **NO se guardan** (no hay una segunda copia en texto plano que el owner no sabe que tiene). (2) **NUEVO** `main/arl-colmena-bridge.js`: 8 canales IPC y un Chromium real (`contextIsolation:true, nodeIntegration:false, sandbox:true`) con la partición persistente `persist:arl-colmena` (el MFA se pide UNA vez); el ingreso es un **ciclo**, no un intento (B2C puede pedir usuario y clave en dos pasos: el motor rellena lo que haya y da "Continuar", hasta 6 intentos / 240 s); la detección de error **exige que el mensaje sea visible** (para no avisar "credenciales rechazadas" en falso); `will-download` + `setSavePath` guardan el Excel donde el proceso lo va a buscar; y un explorador de XHR registra lo que la SPA pide (el insumo para automatizar el export). (3) El **modal** con el botón "Conectar con la ARL" (la clave en `type="password"`), que la 📦1230 movió del 3.2.1 al 3.2.3. (4) `preload.js`: 8 APIs de la ARL + el aviso de cambio de estado. (5) `main.js` registra el watcher.

**Lo que NO se tocó.** La base de datos (ni una escritura), la conciliación de la 📦1172 (sigue siendo de solo lectura) y `utils/colmenaExcel.js`.

**Re-apunte.** El check G4 del `main/test-reportes-accidentes-conciliacion.js` se re-apuntó al sello de la ronda (§7.3). En la 📦1230 los checks de UI (C1..C9) se re-apuntaron del 3.2.1 al 3.2.3 y se añadieron C13 y C14. Ningún check se borró.

**Verificación.** El test propio nuevo `main/test-arl-colmena-conexion-1229.js`: **42/42 checks + 4 mordidas** (eran 40/40 antes de la re-apuntada de la 📦1230). Los del módulo: conciliación 66/66, extracción 37/37, análisis 39/39, cards 39/39, secretos 16/16 y auth-credentials 23/23.

**Batería global.** **260 tests, 256 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Probarlo en la app**: hay que **cerrar y volver a abrir la app**; Gestión de la Salud → (el 3.2.3, donde quedó el botón tras la 📦1230) → "Conectar con la ARL" → usuario y clave; si la ARL pide un segundo factor, se resuelve en la ventana del portal (ninguna verificación se salta); y en el portal, *Reportes → Accidentalidad - Enfermedad Laboral → Eventos Accidente y Enfermedad Laboral por Empresa → Exportar Reporte* para que el `.xlsx` caiga en la carpeta y la tabla lo muestre. Las trazas quedan en `logs/main.log` con el prefijo `[ArlColmena]`. (2) **El export automático**: el explorador de XHR del bridge ya captura las peticiones que hace la SPA, así que la próxima ronda puede disparar el export con el endpoint **medido** (no adivinado). (3) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1230 · La ARL en el 3.2.3 y la tabla que habla el idioma del Excel de Colmena

**Lo que pidió el owner.** Con la captura del 3.2.3: *"ok pero esta en la seccion equivocada debe estar en la seccion de registro y analisis estadistico que es la seccion de donde leeo la informacion del excel, ahora bien debes trasladarlo a este submofdulo ademas de ajustar la tabla para que muestre los datos deseados que si tne el excel que descarga de colmena"*. Y dos decisiones suyas en el questionario de la ronda: **solo "Días IT"** como columna nueva, y **quitar la columna Sexo y su gráfico** (ni el Excel de Colmena ni la base de personal tienen el sexo: no hay de dónde sacarlo sin inventar).

**Lo que encontró la medición (contra el export real de Colmena y contra el código).** (1) El export de Colmena trae **~44 columnas** y **NO trae "Año" ni "Sexo"**: como el lector viejo se saltaba toda fila sin año válido (`if (!anio || anio < 2000 || anio > 2099) continue`), con el Excel de la ARL la tabla habría quedado **VACÍA** (y sin ningún error visible: la app decía "no hay registros"). (2) El Año y el MES se pueden **derivar de la fecha** del evento (no es inventar: es el mismo dato). (3) El 3.2.3 guardaba cada accidente en un **arreglo de 19 posiciones fijas** y el render usaba **índices LITERALES** (`col === 12` para el badge de mortal, `countBy(data, 13)` para la parte del cuerpo): quitar una columna mueve **todas** las posiciones de una vez. (4) `base_personal` **no tiene columna `sexo`** (su schema va de `id, empresa_id, nombres, apellidos, cedula, tipo_documento...` a `empresa_usuaria`): el sexo no se podía rellenar desde ningún lado. (5) El normalizador de `utils/colmenaExcel.js` **QUITA la tilde en vez de convertirla** (`replace(/[\u0300-\u036f]/g, '')` sobre texto ya compuesto, U+00F3): "Descripción" queda "descripcin" y ninguna alias calza. (6) `cellDates: true` mete la celda de fecha en la **zona horaria local**: el 15/05/2024 se leía como 14/05/2024.

**Lo que cambió.** (1) **NUEVO** `utils/registroEstadisticoExcel.js`: el lector del 3.2.3. Mapea **por nombre** (encabezado normalizado + alias, con el orden de las reglas decidiendo a quién le toca cada columna y sin asignar dos veces la misma), **deriva el año y el mes** de la fecha cuando el archivo no los trae, lee los **Días IT** (los "Días IT Aprobados" NO), normaliza el evento ("AT" → "At") y la marca mortal ("NO" → "NO"), junta nombres y apellidos, y **reporta como aviso** las columnas que no reconoce (no las adivina). También resuelve el normalizador con NFD (convierte la tilde de verdad) y lee las fechas **sin** `cellDates` (serial + UTC). (2) **La tabla del 3.2.3**: fuera la columna **Sexo** y el gráfico **"Severidad por Sexo"** (8 gráficos ahora), entra **Días IT** al final → **19 campos** con los índices 0..18 (el corrimiento se hizo en una sola pasada: badges, filtros, tablero, alertas, recomendaciones y modal de detalle). (3) **El botón y el modal de la ARL** están **en el 3.2.3** (en el header, con SVG inline y clases `kair-s323`); el 3.2.1 se queda solo con `tomarExcelDeLaARL()` (la conciliación no se rompe) y su lógica solo con el caso `arl-estado`. (4) **`main.js`**: `registro-estadistico:cargar-datos` reescrito (usa el lector y devuelve el archivo de origen) + **NUEVO** `registro-estadistico:carpeta` (la carpeta del 3.2.3 y la subcarpeta **"ARL Colmena"**, donde tiene que caer el Excel del portal); el lector busca **primero** el Excel de la ARL (el más reciente de esa subcarpeta) y después el de la raíz del 3.2.3. (5) El **chip "Fuente: &lt;archivo&gt;"** en la barra de herramientas. (6) Los **sellos**: el 3.2.1 a `FURAT-20261218-v8-arl-movida` (los 4 sitios) y el 3.2.3 a `RES-20261218-v3-arl` (los 3 sitios).

**Lo que NO se tocó.** La conciliación de la 📦1172 (sigue de solo lectura), `utils/colmenaExcel.js` (el lector nuevo tiene su propio normalizador: el viejo no se tocó), la base de datos y la paleta de los demás módulos.

**Re-apunte.** Los checks C1..C9 del test de la 📦1229 (la UI de la ARL) se re-apuntaron del 3.2.1 al 3.2.3 (mismo nombre, otra sección) y se añadieron C13 y C14; el D1 (los 4 sellos) y la mordida E3 se re-apuntaron; el check de los ids del `tests/registro-estadistico/test-premium.js` perdió el id del gráfico que se fue (el check sigue vivo). Ningún check se borró (§7.3).

**Verificación.** El test propio nuevo `main/test-registro-estadistico-arl-1230.js`: **59/59 checks + 5 mordidas** (las 5 muerden; la última es la del modal, que hace clic de verdad con jsdom). El de la 📦1229 en **42/42 + 4 mordidas**. Los del 3.2.3: premium **24/24** y paginación **23/23**.
**El bug que reportó el owner (y el arreglo).** Al probar el modal de la ARL, el owner escribió que *"cuando intento escribir se desaparece el modal"*. La causa estaba en el código: el fondo del modal del 3.2.3 **es el contenedor** del formulario (en el 3.2.1 el overlay era un `div` aparte, por eso allí no pasaba) y el listener del fondo cerraba el modal con **cualquier** clic: escribir en un input es un clic, y ese clic sube hasta el fondo. Ahora el cierre por clic mira **qué** se hizo clic (`if (e.target === overlay)`), como ya hacía el modal de detalle del mismo módulo. La prueba es de verdad: el test propio carga el módulo en **jsdom** (ya era devDependency), hace clic en el input del usuario y comprueba que el modal **sigue abierto**, que la X y Cancelar **sí** lo cierran y que el clic en el **fondo** también lo cierra; y una mordida quita la guarda para ver que el check muerde. Lo que el owner todavía tiene que probar en la app es el ingreso de verdad (usuario y clave).

**Batería global.** **260 tests, 256 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Probarlo en la app**: **cerrar y volver a abrir la app**; Gestión de la Salud → 3.2.3 "Registro y Análisis Estadístico": tiene que verse el botón "Conectar con la ARL" en el header, la tabla con 19 columnas (sin Sexo, con Días IT al final) y el chip "Fuente: ...". (2) **El flujo completo**: conectar con la ARL → exportar el reporte en el portal → el `.xlsx` cae en `3.2.3/ARL Colmena` → la tabla se relee sola y muestra los datos de Colmena (el año y el mes salen de la fecha). (3) **El export automático** (el endpoint medido en la sesión real) sigue siendo la próxima ronda de la ARL. (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1231 · La descarga del Excel de la ARL: sola, y con la ruta a la vista

**Lo que pidió el owner.** Con las capturas del proceso manual (el login en el portal de Colmena, la página del reporte "Eventos (AT - EL) por Empresa" y el aviso de "¡Los registros en formato Excel se han descargado exitosamente!"): *"al descargar no veo o no se donde se guarda el excel que descarga desde electron, tambien debemos haer que esto sea automatico que lo haga la app"*.

**Lo que encontró la medición (contra el disco y contra el código).** (1) El archivo **SÍ** había caído en la carpeta correcta: `<3.2.3>/ARL Colmena/ReporteEventosEmpresaAT.xls` (18-dic-2026 19:43:22, 32 KB), pero la UI solo mostraba el **nombre**, no la ruta: el owner no lo encontraba porque la ruta vive en `G:\Mi unidad\2. Trabajo\...\3.2.3 ...\ARL Colmena\`. (2) **La ARL exporta `.xls`, no `.xlsx`** (el nombre real del portal es `ReporteEventosEmpresaAT.xls`) y el buscador del 3.2.3 solo aceptaba `.xlsx`: el archivo caía ahí y **la tabla no lo mostraba nunca**, sin ningún error visible (solo una tabla que no cambia: el bug invisible). (3) El log real (`%APPDATA%\sgsst-electron-app\logs\main.log`) no tenía ninguna traza de la descarga: no se podía saber dónde había quedado. (4) El portal es una SPA detrás de Imperva y su API no se puede leer desde afuera (medido en la 📦1229), así que automatizar **no** es adivinar un endpoint: es navegar a la página y operate sobre lo que hay en pantalla. (5) La URL del reporte, medida en la barra del navegador del owner: `portalcliente.colmenaseguros.com/reports/accidentalidad-enfermedad/eventos-por-empresa/1.1.6.4.4`.

**Lo que cambió.** (1) **El buscador acepta `.xls` y `.xlsx`** (`buscarExcelRegistroEstadistico` en `main.js`) y el handler de carga devuelve la **ruta completa** (`ruta`) además del nombre: el bug invisible de la 📦1230 queda cerrado. (2) **El bridge automatiza la exportación**: la URL medida (`URL_REPORTE`), `MEDIR_PAGINA` (lista los botones visibles con su texto, su clase y sus metadatos), `CLIC_BOTON` (elige y hace clic: "Buscar" y después el de Excel, por texto, por metadatos y por clase de bootstrap-icons) y el canal nuevo `arl:exportar`. La sesión se usa si está viva; si no, se entra con las **credenciales cifradas** que el owner dejó guardadas ("Recordar en este equipo"); y **todo lo que se midió queda escrito en el log** (`[ArlColmena] el reporte tiene N botones visibles: ...`). Si el botón no aparece, **no se adivina**: la ventana queda a la vista y el owner lo hace a mano (el archivo se guarda igual). (3) **La descarga se guarda donde debe y no pisa nada**: `_rutaLibre` busca un nombre libre (`ReporteEventosEmpresaAT (2).xls`), la ruta final queda en el log y en la UI, y sin carpeta preparada se avisa que el archivo iría al Descargas de Windows. (4) **La UI del 3.2.3**: botón "Descargar Excel de la ARL" en el header, **aviso emergente** (aparece solo cuando hay algo que avisar) con el nombre y la ruta completa + "Abrir carpeta", y el chip "Fuente" con la ruta completa en el `title` y su botón de carpeta.

**Lo que NO se tocó.** La conciliación del 3.2.1, `utils/colmenaExcel.js`, el lector `utils/registroEstadisticoExcel.js` (ya leía el `.xls` de la ARL: medido contra el archivo real → 44 encabezados, 3 registros, 0 omitidos), la base de datos (ni una escritura) y la paleta de los demás módulos.

**Lo que cazó el test (y no los ojos).** (1) El dominio de la URL del reporte había quedado escrito `colmenaseguuros` (con una "e" de más) mientras el `PORTAL_URL` que ya funcionaba decía `colmenaseguros`: la navegación habría fallado en vivo, sin error claro. (2) Un error del propio parche (`split(ancla).join(insercion)` **borra** la línea del ancla) dejó al 3.2.3 sin botón "Volver" (`kBtnBack`) y sin el listener del checkbox "Recordar": **lo caza el test premium** (los 48 ids del contrato HTML↔JS), no la vista.

**Verificación.** El test propio nuevo `main/test-arl-colmena-export-1231.js`: **38/38 checks + 6 mordidas** (las 6 muerden; los dos ultimos son FUNCIONALES: el export pide conexion sin sesion y la descarga no pisa el reporte anterior). El de la 📦1230 en **59/59 + 5 mordidas**, el de la 📦1229 en **42/42 + 4 mordidas**, la conciliación en **66/66**, el premium del 3.2.3 en **24/24** y la paginación en **23/23**. Ningún check se borró (§7.3).

**Batería global.** **261 tests, 257 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Probar la descarga automática en la app**: cerrar y volver a abrir la app; Gestión de la Salud → 3.2.3 → "Descargar Excel de la ARL" → la app entra (con las credenciales cifradas, si quedaron guardadas), abre el reporte, busca y exporta → el archivo cae en `3.2.3 / ARL Colmena` → el aviso muestra la ruta y la tabla se relee sola. (2) **Si el botón de Excel no aparece**, el log dice qué botones SÍ había: con esa medición se ajusta el selector (no se adivina). (3) **El export automático por API** (con el endpoint medido dentro de la sesión real) es la ronda que sigue a la de la UI. (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1232 · El flujo completo de la ARL: entrar, elegir el módulo, llenar los filtros y exportar

**Lo que pidió el owner.** Con las capturas del login, de la pantalla "Selecciona un módulo" y del reporte con los filtros vacíos: *"definitivamente no es automatico, la app me abre una ventana de electron para conectarse a la plataforma de colmena pero tengo que hacer todo manual no es el objetivo trazado no se ha cumplido, revisa uqe hace falta para que la app lo pueda descar solo"*.

**Lo que encontró la medición (contra el log y contra las capturas).** (1) El log de la app (`%APPDATA%\sgsst-electron-app\logs\main.log`) tenía **7 líneas** de la ARL y **ninguna del export**: solo "abriendo el portal de la ARL" (4 veces) y "sesion iniciada en la ARL" (1 vez) → **el ingreso automático nunca se automatizó de verdad**. (2) **La causa del login**: el campo de usuario del portal es un input de Material con placeholder **"Usuario"** (sin id, sin name y sin autocomplete) y el selector del bridge solo buscaba `#username`, `name="username"`, `autocomplete="username"` y `type="email"` → no lo encontraba y el ciclo esperaba hasta 240 s sin hacer nada. (3) **Después del login hay una pantalla "Selecciona un módulo"** (Oficina Digital / Prevención) y los reportes viven en **Oficina Digital**. (4) **El reporte tiene filtros obligatorios** (marcados con *: tipo de caso, tipo de accidente, fechas, origen, cobertura, tipo de trabajador, casos PRIC, casos 1401, incapacidad, sede y departamento) y en una sesión nueva vienen en "Selecciona una opción" y **sin fechas**: sin llenarlos, "Buscar" no busca nada. (5) **En la UI faltaba el paso que encadena**: el export pedía conexión y, al terminar el ingreso, la descarga **no seguía sola**.

**Lo que cambió.** (1) **El login se mide y se llena de verdad**: `MEDIR_ENTRADA` (los inputs y los botones visibles) + `RELLENAR_ENTRADA` (el campo de usuario por id, name, autocomplete, placeholder, aria-label, primer input de texto visible y hasta el que está justo antes del de la clave; el botón "Ingresar" por TEXTO). Lo medido queda en el log. (2) **La pantalla "Selecciona un módulo"**: `CLIC_MODULO` elige "Oficina Digital", que es donde están los reportes. (3) **Los filtros del reporte**: `MEDIR_REPORTE` (los selects con sus opciones y los campos de fecha) + `LLENAR_REPORTE` (la opción "Todos" de cada select —o la primera con valor— y el rango del 1 de enero del año en curso hasta hoy, en dd/mm/aaaa o ISO si el input es `type="date"`). (4) **La secuencia completa**: módulo → reporte → filtros → "Buscar" → Excel, con un reintento por el módulo si la página cargada no es el reporte. (5) **La UI encadena**: si el export pide conectar, al terminar el ingreso la descarga sigue sola (el owner aprieta UN botón). (6) **Telemetría de la API**: el explorador ahora mide también las cabeceras (`onBeforeSendHeaders`), así que el endpoint del export queda **medido** en el log para la vía directa por API.

**Lo que NO se tocó.** La base de datos (ni una escritura), la conciliación del 3.2.1, el lector del Excel, la verificación del login (sigue sin saltaarse ninguna) y la paleta de los demás módulos.

**Lo que cazó el test (y no los ojos).** (1) El `chk` del test propio evaluaba las funciones como si fueran booleanos (`!!cond`): daba verde siempre, y la prueba funcional decía `{"ok":false,"motivo":"no hay campo de usuario"}` — **un check que no se ejecuta no verifica nada**. (2) El setter del valor usaba el prototipo de `HTMLInputElement` para los `<select>` del reporte y reventaba. (3) El flag "i" de los selectores de atributo (CSS4) no existe en todos los motores: el filtrado se hace en JS.

**Verificación.** El test propio nuevo `main/test-arl-colmena-flujo-1232.js`: **28/28 checks + 5 mordidas**, con **dos pruebas funcionales en jsdom** que reproducen la página real del portal (según las capturas): el login (placeholder "Usuario" + botón "Ingresar") se llena y se le da clic, y los filtros del reporte quedan puestos ("Todos" en cada select + la fecha inicial y la final). El de la 📦1231 en **38/38 + 6 mordidas**, el de la 📦1230 en **59/59 + 5 mordidas**, el de la 📦1229 en **42/42 + 4 mordidas**, la conciliación en **66/66**, el premium del 3.2.3 en **24/24** y la paginación en **23/23**. Ningún check se borró (§7.3): el B3 de la 📦1231 se re-apuntó al texto nuevo.

**Batería global.** **262 tests, 258 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Probar el flujo completo en la app**: hay que **cerrar y volver a abrir la app** (el bridge cambió); Gestión de la Salud → 3.2.3 → "Descargar Excel de la ARL" → la app entra, elige el módulo, llena los filtros, busca y exporta → el aviso muestra la ruta y la tabla se relee sola. (2) **Si algún paso no se reconoce**, el log dice qué se midió en cada paso (`[ArlColmena] el login tiene N inputs: ...`, `el reporte tiene N select y M campos de fecha`, `filtros puestos: ...`, `boton Buscar: ...`, `boton Excel: ...`): con esa medición se ajusta sin adivinar. (3) **El export por API**: el endpoint ya se mide con las cabeceras, así que la próxima ronda puede pedirlo sin ningún clic. (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1233 · El contrato: la pantalla que faltaba en el camino

**Lo que preguntó el owner.** Con la captura de la ventana del portal en "Selecciona el contrato": *"despues que coloco la clave y usuario manualmente me muestra esto pero no se si ya lo hizo cuando lo descargue manual, tengo dos dudas: la primera es saber si ya funcionó actualziando la informacion de la tabla con el excel descargado y porque la app no ingresa sola solo me muestra la ventana con mis datos ya tipeados aparentemente ingresa pero se queda ahi donde te puestro la imagen con la seelecion de las empreasas deberia pdoer segui avanzando sola"*.

**Lo que encontró la medición (contra el log, contra el disco y contra las capturas).** (1) **El login YA se automatizó**: el log del 18-dic-2026 20:35 dice `formulario llenado (usuario+clave)` a las 20:35:18 y `sesion iniciada en la ARL` a las 20:35:22 — la app rellena los dos campos y da "Ingresar" sola (eso lo arregló la 📦1232). (2) **Después de eso no hay ni una línea más de la ARL en el log**: la ventana se queda en "Oficina Digital ARL" → **"Selecciona el contrato"** ("Elige el contrato que deseas administrar", con la lista de contratos y un buscador). Los reportes del portal viven **dentro de un contrato**: sin elegirlo, la página no deja cargar el reporte. **Ese paso no estaba en el código porque nadie sabía que existía**: solo se ve entrando con la sesión real. (3) **La tabla SÍ lee el Excel**: en la captura hay 54 registros y el chip "Fuente: ReporteEventosEmpresaAT (2).xls". Y el disco lo confirma: `ReporteEventosEmpresaAT.xls` (32 KB, 19:43:22) y `ReporteEventosEmpresaAT (2).xls` (139 KB, **20:32:57**) — el segundo lo bajó el owner a mano, tres minutos ANTES del ingreso automático de las 20:35, con la app mirando. **La app no descargó nada sola**: se quedó en la pantalla del contrato. (4) **El endpoint del export ya estaba medido**: el 18-dic-2026 20:32:55, mientras el owner hacía el reporte a mano, el explorador de la 📦1232 midió `GET /portal/back/accidentality/report?...&reportType=Excel&contractId=69819&withNumWith=1074911` (con token). **No se adivinó: se midió.**

**Lo que cambió.** (1) **El paso que faltaba**: `SELECCIONAR_CONTRATO` (el script que se inyecta) + `_seleccionarContrato` (en el bridge). Se mide la pantalla, se junta la lista de contratos (el nodo del "Nit" y, subiendo, su tarjeta: número, nombre y Nit) y se elige el que **contiene el nombre de la empresa** (que la app ya tiene: "Aseplus" → "1074911 ASEPLUS CARIBE SAS / Nit 900829731"). El camino completo: login → módulo → **contrato** → reporte → filtros → buscar → Excel. (2) **Si ninguno coincide, no se adivina**: se devuelve la lista (en el log y en el error `SIN_CONTRATO`) y el owner decide; si en pantalla hay un solo contrato, ese se elige. (3) **La descarga por la API medida, como respaldo**: cuando el botón de Excel no aparece en la página, la app pide el MISMO archivo por `GET /portal/back/accidentality/report` con el token medido y las cookies de la sesión, armando los parámetros con los filtros que MIDÓ (los select de la página), las fechas del filtro, el número de contrato y el `contractId` que salió en las peticiones de la SPA. **Y solo se usa si el contrato y el token también quedaron medidos**: si falta el `contractId` o el número de contrato, la app NO pide el archivo por API (podría traer los datos de otra empresa) y avisa. (4) **La UI**: la empresa viaja al export (`preload.js` → `arl:exportar` → `params.empresa`) y, cuando lo que falta es el contrato, el error lo dice (`SIN_CONTRATO`: "No se pudo elegir el contrato en el portal").

**Lo que NO se tocó.** La base de datos (ni una escritura), la conciliación del 3.2.1, el lector del Excel, la tabla del 3.2.3, la verificación del login (sigue sin saltaarse ninguna) y la paleta de los demás módulos.

**Lo que cazó el test (y no los ojos).** (1) **El test copiaba el texto crudo del template literal**: los scripts inyectados viven en backticks, así que en el archivo sus regex van con doble barra (`/nit\\s*/`); al copiar ese texto a un `eval` la barra se come y el regex pasa a buscar una barra literal: la prueba funcional decía "no se ve la lista de contratos" con un script **correcto**. La extracción ahora **evalúa** el template literal. Este trap venía dormido desde la 📦1232. (2) **`'a' + b + ' = '.length` se pega solo al último string**: `i + 'const ' + nombre + ' = '.length` es un STRING → `slice("12345const...")` → `NaN` → `slice(0, ...)` → devolvía el archivo entero (`SyntaxError: Unexpected token 'const'`). (3) **El climb del contrato subía de más**: con un solo contrato en pantalla, la tarjeta se llevaba el título de la pantalla; ahora para cuando el padre ya trae el título, y el bloque de la pantalla se descarta.

**Verificación.** El test propio nuevo `main/test-arl-colmena-contrato-1233.js`: **29/29 checks + 5 mordidas**, con **cuatro pruebas funcionales**: la lista **real** de contratos de la captura (los tres: ASEPLUS CARIBE SAS, ASESORIA DE SERVICIOS LABORALES ASEL y TEMPOACTIVA EST SAS) → se elige ASEPLUS CARIBE SAS, se leen su Nit (900829731) y su número (1074911) y se hace **un** clic; una empresa que no está en la lista → **no** se hace clic y se devuelve la lista; un solo contrato → se elige ese; una página que no es la de contratos → no se hace clic. La quinta (en `vm`) arma la petición de export con el contrato medido y las fechas. Los otros: la 📦1232 en **28/28 + 5**, la 📦1231 en **38/38 + 6**, la 📦1230 en **59/59 + 5**, la 📦1229 en **42/42 + 4**, la conciliación en **66/66**, el premium del 3.2.3 en **24/24** y la paginación en **23/23**. **Dos checks viejos se re-apuntaron, ninguno se borró** (§7.3): el B8 de la 📦1231 ("el bridge NO adivina el endpoint") pasó a "el endpoint que usa está MEDIDO y solo se usa con contrato y token medidos", y el C1 (`api.arlExportar()` → `api.arlExportar(`).

**Batería global.** **263 tests, 259 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Probar el flujo completo en la app**: hay que **cerrar y volver a abrir la app** (el bridge cambió); Gestión de la Salud → 3.2.3 → "Descargar Excel de la ARL" → la app entra, elige el módulo, **elige el contrato**, llena los filtros, busca y exporta → el aviso muestra la ruta y la tabla se relee sola. (2) **Si algún paso no se reconoce**, el log dice qué midió en cada paso (`[ArlColmena] el login tiene N inputs: ...`, `contrato elegido: ...`, `el reporte tiene N select y M campos de fecha`, `filtros puestos: ...`, `boton Buscar: ...`, `boton Excel: ...`): con esa medición se ajusta sin adivinar. (3) **Si el contrato no coincide** con la empresa, el error lo dice y el log lista los contratos que hay: se ajusta la regla de elección con esa medición. (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1234 · El botón de conectar también tenía que seguir con la descarga

**Lo que preguntó el owner.** Con la captura del modal de conexión y de la ventana del portal en "Selecciona el contrato": *"se queda en la ventana que te muestro puedes identificar porque no avanza? para solucionarlo"*.

**Lo que encontró la medición (contra el log y contra el reloj de los archivos).** (1) **El flujo del contrato de la 📦1233 nunca se intentó.** El log del 18-dic-2026 20:59 dice: `abriendo el portal de la ARL` → `el login tiene 0 inputs` → `formulario llenado (usuario+clave)` → `sesion iniciada en la ARL` — **y ahí se corta**. Ni `contrato elegido`, ni `el reporte tiene N select`, ni `boton Buscar`. El paso del contrato vive en el flujo de **export**, y ese flujo **nunca arrancó**. (2) **La causa: el owner presionó "Conectar con la ARL", y ese botón terminaba en el ingreso.** El encadenado de la 📦1232 ("si el export pide conexión, al terminar el ingreso la descarga sigue sola") solo corría si el owner venía del botón **"Descargar Excel de la ARL"** (la bandera `exportarAlConectar`); si venía del botón "Conectar", el flujo hacía `setTimeout(closeArlModal, 1200)` y listo. Y el modal lo promete: *"se ingresa con tus datos y el Excel de accidentes queda en la carpeta 3.2.3 / ARL Colmena"*. (3) **La app que probaba no tenía los últimos arreglos**: el bridge se modificó por última vez a las **20:44:43** y la app había arrancado a las **20:41:01** → la app corriendo no tenía los dos últimos ajustes del contrato (el climb que subía de más y el bloque de la pantalla que se colaba como contrato). Cada vez que se toca el bridge hay que cerrar y volver a abrir la app.

**Lo que cambió.** (1) `submitArl`: al terminar el ingreso, la descarga sigue sola **siempre**, venga del botón de conectar o del de descargar; la rama que solo cerraba el modal desapareció (la bandera se sigue bajando, para no romper lo de la 📦1232). (2) `exportarReporte`: registra `arranca la descarga del Excel (empresa: ...)` **antes del `try`**, así el log dice si el flujo arrancó — antes no había forma de distinguir "no arrancó" de "arrancó y falló", y esa confusión costó la ronda anterior.

**Lo que NO se tocó.** La base de datos (ni una escritura), el lector del Excel, la tabla del 3.2.3, la verificación del login (sigue sin saltarse ninguna), el paso del contrato de la 📦1233 y la paleta de los demás módulos.

**Verificación.** El test propio nuevo `main/test-arl-colmena-encadenado-1234.js`: **12/12 checks + 3 mordidas** (entre ellas: si vuelve la rama que solo cierra el modal, el check A2 muerde). Los de la ARL siguen en verde: la 📦1233 en **29/29 + 5**, la 📦1232 en **28/28 + 5**, la 📦1231 en **38/38 + 6**, la 📦1230 en **59/59 + 5**, la 📦1229 en **42/42 + 4**, el premium del 3.2.3 en **24/24** y la conciliación en **66/66**. Ningún check se borró (§7.3).

**Batería global.** **265 tests, 261 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Cerrar y volver a abrir la app** (el bridge cambió otra vez, a las 21:1x) y probar el flujo completo: Gestión de la Salud → 3.2.3 → **"Conectar con la ARL"** (o "Descargar Excel de la ARL") → la app entra, elige el módulo, **elige el contrato**, llena los filtros, busca y exporta → el aviso muestra la ruta y la tabla se relee sola. (2) **El log ahora dice si el flujo arrancó**: la línea `arranca la descarga del Excel (empresa: ...)` es la primera del flujo; si no está, el flujo ni siquiera empezó (y hay que mirar la UI, no el bridge). (3) **Si algún paso no se reconoce**, el log dice qué midió en cada paso (`el login tiene N inputs: ...`, `contrato elegido: ...`, `el reporte tiene N select y M campos de fecha`, `filtros puestos: ...`, `boton Buscar: ...`, `boton Excel: ...`): con esa medición se ajusta sin adivinar. (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1235 · Los filtros del portal no son `<select>`: son de Material

**Lo que reportó el owner.** Con la captura de la ventana del portal ya en el reporte "Eventos (AT - EL) por Empresa" y con los filtros en "Selecciona una opción": *"avanzo pero quedo hasta aqui no seleciono todos en las casillas obligatorios, y las fechas siempre van a ser desde el 1 de enero del presente año hasta la fecha actual en la que se hace la consulta, revisa porque se freno para que podamos avanzar"*.

**Lo que encontró la medición (contra el log).** (1) **El flujo llegó hasta el reporte**: `arranca la descarga del Excel (empresa: Aseplus)` (21:11:35) → `contrato elegido: 1074911 ASEPLUS CARIBE SAS Nit 900829731` (21:11:35) → `abriendo el reporte de la ARL` (21:11:38). **El paso del contrato de la 📦1233 funcionó** y eligió el contrato correcto, con su Nit. (2) **El frenó fue en la medición**: `la pagina no es el reporte: se reintenta por el modulo` (21:11:43) y, al reintentar, **`error al exportar: Cannot read properties of null (reading 'selects')`** (21:11:48). La causa: la app mide `document.querySelectorAll('select')` y contaba **CERO**, así que tomaba la página correcta por "otra página". **Los filtros del portal NO son `<select>` nativos**: son **`mat-select`** (`role="combobox"`) y las fechas son un **`mat-datepicker`** con calendario (con su icono de calendario y su lápiz al lado). (3) La regla de fechas del owner quedó anotada: **del 1 de enero del año en curso hasta la fecha de la consulta** — que es lo que ya hacía `_fechasFiltro()`.

**Lo que cambió.** (1) **La medición ve los dos tipos**: `MEDIR_REPORTE` ahora cuenta `select` nativos Y `combos` (`mat-select`, `[role="combobox"]`), y marca si cada campo de fecha es de **solo lectura**. (2) **Un desplegable de Material se abre y se elige**: el script nuevo `LLENAR_MATERIAL` (async, porque hay que esperar a que el panel se abra) hace clic en el desplegable, espera, busca la opción "Todos"/"Todas" (o la primera con valor) y la elige. (3) **El calendario**: se hace clic en el campo de fecha, se busca el día por su `aria-label` ("1 de enero de 2026", "18 de diciembre de 2026") y, si el mes no está en pantalla, se retrocede con el botón de mes anterior hasta 14 veces. Si el campo **sí** acepta escritura, se escribe la fecha directamente. (4) **El crash**: `if (!espera.ok || !medir)` antes de leer la medición, y el reintento ya no confunde "no hay `<select>`" con "no es la página". (5) **La medición se deja escrita siempre** (`medicion del reporte: {...}`), aunque el flujo falle: sin eso no se puede distinguir "no es la página" de "la medición falló" — y esa confusión costó dos rondas. (6) **El id del contrato** (que no sale en la página) se busca ahora en las URLs de la SPA, en los **cuerpos** de las peticiones (el explorador guarda `uploadData`) y en las **cookies** de la sesión; si no aparece en ninguno, la descarga por API **no se hace** (podría traer los datos de otra empresa) y la app avisa.

**Lo que NO se tocó.** La base de datos (ni una escritura), el lector del Excel, la tabla del 3.2.3, el paso del contrato de la 📦1233 (funcionó) y la paleta de los demás módulos.

**Lo que cazó el test (y no los ojos).** (1) **Dos checks viejos hubo que re-apuntarlos** (§7.3): el A4 de la 📦1233 miraba un **comentario** (los comentarios se reescriben → ahora mira la conducta) y el D5 llamaba a `_parametrosExport` con tres argumentos (la firma ahora recibe el id del contrato **medido**). (2) **El extractor de funciones de los tests tiene que traerse el `async `**: sin eso, el `vm` responde "await is only valid in async functions" y la prueba funcional muere sin explicar nada.

**Verificación.** El test propio nuevo `main/test-arl-colmena-filtros-1235.js`: **19/19 checks + 3 mordidas**, con **dos pruebas funcionales en jsdom** sobre una página Material simulada (un `role="combobox"` con su panel de opciones y un calendario con celdas `aria-label`): el desplegable se abre, se elige **"Todos"** y las **dos fechas** (1 de enero y hoy) se eligen en el calendario. Los de la ARL siguen en verde: la 📦1234 en **12/12 + 3**, la 📦1233 en **29/29 + 5**, la 📦1232 en **28/28 + 5**, la 📦1231 en **38/38 + 6**, la 📦1230 en **59/59 + 5**, la 📦1229 in **42/42 + 4**, el premium del 3.2.3 en **24/24**, la paginación en **23/23** y la conciliación en **66/66**.

**Batería global.** **265 tests, 261 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Cerrar y volver a abrir la app** (el bridge cambió) y probar: Gestión de la Salud → 3.2.3 → "Conectar con la ARL" → la app entra, elige el módulo, **elige el contrato**, **llena los filtros** (los desplegables y las dos fechas) y exporta. (2) **El log dice qué pasó en cada paso**: `arranca la descarga del Excel (empresa: ...)`, `contrato elegido: ...`, `medicion del reporte: {select: N, desplegables: N, fechas: N}`, `filtros de Material puestos: ...`, `problemas de los filtros: ...`, `boton Buscar: ...`, `boton Excel: ...`. Con esa medición se ajusta sin adivinar. (3) **Si las fechas no se ponen**, el respaldo es la descarga por la API (que usa la regla del owner: 1 de enero del año en curso → hoy); esa vía necesita el id del contrato medido, y por eso ahora se busca en las URLs, los cuerpos y las cookies. (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1236 · Los scripts de la página se tienen que invocar

**Lo que reportó el owner.** Con la captura de la ventana del portal ya en el reporte y con los filtros sin llenar: *"no paso de ahi, yo coloque manualmente el primer filtro de seleccion en todo para ver si avanzava pero nada, revisa"*.

**Lo que encontró la medición (contra el log y contra el código).** (1) El flujo llegaba al reporte (`arranca la descarga del Excel (empresa: Aseplus)` → `contrato elegido: 1074911 ASEPLUS CARIBE SAS Nit 900829731` → `abriendo el reporte de la ARL`) y se frenaba con `la pagina no es el reporte: se reintenta por el modulo` y `medicion del reporte: {"url":"(sin medicion)","select":0,...}`. (2) **La causa no era el portal**: `MEDIR_REPORTE` y `CLIC_MODULO` estaban escritos como `(function () { ... })` **sin la llamada final**. `executeJavaScript` devuelve entonces la **función** (que no se puede serializar) y no el resultado: la medición **nunca se ejecutó** y el clic al módulo tampoco. (3) Por eso los filtros nunca se llenaron: todo lo de las rondas 📦1232 y 📦1235 (medir, abrir el `mat-select`, elegir "Todos", tomar las dos fechas del calendario) estaba escrito y probado en el test, pero **en la app real nunca corrió**. (4) El propio test de la ronda apuntaba al mismo lado: `w.eval(script)` de una función sin llamar devuelve **la función**, y `JSON.stringify` de una función da `undefined` → los dos checks funcionales caían con `Cannot read properties of undefined (reading 'length')`.

**Lo que cambió.** (1) **Los dos scripts se invocan** (`})()`): la medición del reporte y el clic al módulo. (2) **La medición nunca tumba el flujo**: va en `try/catch` y, si algo revienta, devuelve el error (`{error: "...", selects: [], combos: [], fechas: []}`) y el log lo dice (`la medicion del reporte fallo: ...`). (3) **Se espera al formulario, no a los botones**: `_esperarReporte` espera a que existan los filtros (select o desplegable) y va diciendo `esperando los filtros del reporte...`. (4) **Dos pasadas** para los desplegables que dependen de otros (el "Tipo de accidente" se habilita cuando se elige el "Tipo de caso"), saltando los deshabilitados y esperando a que la página se re-renderice entre pasadas. (5) **Después de llenar se verifica**: `filtros que quedaron vacios: N de M`, `los que quedaron vacios: ...` y `fechas que quedaron vacias: N de M`. (6) **No se arma un selector con el id** (un id con comillas revienta el `querySelector` y tumba toda la medición): la etiqueta se busca a mano por el atributo `for`.

**Lo que NO se tocó.** La base de datos (ni una escritura), el lector del Excel, la tabla del 3.2.3, el paso del contrato de la 📦1233, la regla de fechas del owner (1 de enero del año en curso → hoy) y el respaldo por la API medida.

**Lo que cazó el test (y no los ojos).** Dos checks viejos estaban caídos y hubo que **re-apuntarlos** (§7.3): el B3 de la 📦1231 pedía `await _medirPagina(win)` (esa medición quedó sin uso cuando los botones se midieron dentro del clic) y el F1 de la 📦1232 miraba una ventana fija de 6.000 caracteres que quedó corta cuando el flujo creció (ahora toma el bloque completo de la función).

**Verificación.** El test propio nuevo `main/test-arl-colmena-medicion-1236.js`: **24/24 checks + 3 mordidas**, con cuatro pruebas funcionales en jsdom (una medición que revienta devuelve el error sin tumbar el flujo; una página normal se mide bien; el clic al módulo ocurre de verdad; la medición ve los desplegables de Material, que es lo que hace que la espera del flujo avance). Los de la ARL siguen en verde: la 📦1235 en **19/19 + 3**, la 📦1234 en **12/12 + 3**, la 📦1233 en **29/29 + 5**, la 📦1232 en **28/28 + 5**, la 📦1231 en **38/38 + 6**, la 📦1230 en **59/59 + 5**, la 📦1229 en **42/42 + 4**, el premium del 3.2.3 en **24/24**, la paginación en **23/23** y la conciliación en **66/66**.

**Batería global.** **266 tests, 262 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Cerrar y volver a abrir la app** (el bridge volvió a cambiar) y probar: Gestión de la Salud → 3.2.3 → "Conectar con la ARL" → la app entra, elige el módulo, **elige el contrato**, **mide el reporte**, **llena los desplegables y las dos fechas** (1 de enero del año en curso hasta hoy) y exporta. (2) **El log dice qué pasó en cada paso**: `arranca la descarga del Excel (empresa: ...)`, `contrato elegido: ...`, `medicion del reporte: {select: N, desplegables: N, fechas: N}`, `filtros de Material puestos: ...`, `problemas de los filtros: ...`, `filtros que quedaron vacios: N de M`, `boton Buscar: ...`, `boton Excel: ...`. (3) **Si algún filtro queda vacío, el log dice cuál**: ese es el nombre del paso que falta. (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1237 · La ARL recuerda las dos credenciales y solo se llenan los campos obligatorios

**Lo que pidió el owner.** Dos cosas sobre el flujo de la ARL Colmena: que el modal de conectar **recuerde usuario y clave**, y que la ventana de la ARL **llene solo los campos obligatorios** (sin tocar los opcionales), con las fechas **del 1 de enero de 2016 hasta hoy**.

**Lo que encontró la medición (portal real, 19-dic-2026).** (1) **El portal real NO es Angular Material**: es una SPA React/Tailwind con sus propios desplegables y su propio calendario. Los **8 combos obligatorios** son `caseType`, `accidentType`, `origin`, `coverage`, `workerType`, `PRICCase`, `resolutionCase` e `inability`: el `required` está en el **envoltorio** (`<div required id="caseType" title="Tipo de caso" data-testid="auto-complete">`), que contiene el `<input id="caseType" role="combobox" placeholder="Selecciona una opción">`, y el rótulo hermano (`<span class="Dropdown-module_title__2aWfi">Tipo de caso *</span>`) trae la estrella. Los **4 combos opcionales** son `headquarter` (Sede), `occurrenceDepartment` (Departamento de ocurrencia), `occurrenceCity` (Ciudad de ocurrencia, deshabilitado) y `branch` (Sucursal, deshabilitado). (2) **Las fechas** son `input[name="initialDate"]` ("Fecha inicial") y `input[name="finalDate"]` ("Fecha final"), las dos de **solo lectura**, con el rótulo "Fecha de ocurrencia (AT) o de diagnóstico (EL) *"; la final queda **deshabilitada** hasta fijar la inicial. El calendario real abre con foco + `FocusEvent('focusin')`: cabecera "diciembre de 2026" (vista de días) → clic → vista de meses con la cabecera `2026` y botones `ene..dic`; `[data-testid="prev-button"]` resta un año; los botones de día con `gray--200` son de meses vecinos y **no se tocan**; al elegir el día queda `dd/mm/yyyy` y el calendario se cierra. (3) **Medición en vivo**: `MEDIR_REPORTE` marcó `requerido: true` en los 8 combos obligatorios y en las 2 fechas, y `requerido: false` en los 4 opcionales; `LLENAR_REPORTE` respondió `{ok: true, puestos: []}`; `LLENAR_MATERIAL` llenó los 8 obligatorios con "Todos" y las fechas `01/01/2016`..`19/12/2026`, con `problemas: []`; al re-medir, los obligatorios quedaron en "Todos", los opcionales intactos y `finalDate` habilitado.

**Lo que cambió.** (1) **Credenciales**: el bridge suma `_aplicarRecordar(usuario, clave, recordar)`: con `recordar: true` guarda usuario y clave cifrados con `safeStorage` (DPAPI en Windows) en `arl-credentials.enc` (archivo aparte del config, nunca en la base ni en los logs); con `recordar: false` los borra; **sin `recordar`** (la llamada interna de `exportarReporte` que reusa lo guardado) **no toca nada**; si la ARL rechaza y `recordar: false`, borra lo viejo. `arl:credenciales-estado` devuelve usuario **y** clave (descifrada del disco) para que el modal precargue **los dos campos** (`openArlModal`) y marque "Recordar"; `submitArl` manda `{usuario, clave, recordar}`. (2) **Solo los obligatorios**: `LLENAR_MATERIAL` y `LLENAR_REPORTE` saltan todo lo que no es obligatorio (`esRequerido` / `marcaObligatorio`: `[required]` o `aria-required` en el envoltorio, clase `required`, o el `*` del rótulo); `LLENAR_REPORTE` además salta los inputs `readOnly` y se corrigió el bug de `add` (etiqueta duplicada). (3) **Desplegables y calendario reales**: `LLENAR_MATERIAL` suma el camino React — abrir/elegir con `mousedown`/`mouseup`/`click`, dos pasadas para el "Tipo de accidente" que se habilita al elegir "Tipo de caso" — y `calReact`/`encabezadoReact`/`abrirReact`/`navegarReact` para el calendario (foco + `focusin`, vista de meses, `prev-button`, días `gray--200` excluidos); el camino de Angular Material (`mat-select`, `mat-datepicker`) queda como respaldo. (4) **Rango de fechas del owner**: `_fechasFiltro()` pasa de "1 de enero del año en curso" a **`01/01/2016` → hoy** (en `dd/mm/yyyy` e ISO). (5) **Log que distingue obligatorios de opcionales**: `filtros que quedaron vacios: N de M obligatorios (opcionales sin llenar: X de Y)`, `los que quedaron vacios: ...(opcional)` y `fechas que quedaron vacias: N de M obligatorias (opcionales sin llenar: X de Y)`; solo avisa `WARN` si falta un obligatorio. (6) **Detalle cosmético (sin efecto en el llenado)**: `etiquetaDe` de los combos opcionales `occurrenceCity`/`branch` arranca con `[object Object]` y los rótulos obligatorios se repiten ("Tipo de caso Tipo de caso *").

**Lo que NO se tocó.** La base de datos (ni una escritura), el lector del Excel, la tabla del 3.2.3 (sigue de solo lectura), el paso del contrato de la 📦1233, el respaldo por la API medida, los campos opcionales (no se abren ni se llenan) y la fecha opcional del reporte.

**El archivo descargado y la tabla de la interfaz: cómo se conectan.** (1) **Sí se actualiza la tabla sola al bajar el archivo**: el bridge guarda el Excel en la subcarpeta `ARL Colmena` del 3.2.3 (con `_rutaLibre`, que si el nombre ya existe agrega ` (2)`, ` (3)`... y **no pisa** el anterior); al completarse la descarga emite `arl:estado-cambio` con `descarga` y el módulo, que lo escucha en `escucharEstadoArl()`, muestra el aviso con la ruta y llama a `cargarDatosEmpresa()`. Además `exportarArl()`, cuando la descarga vuelve con éxito, muestra "Excel descargado" y hace `await cargarDatosEmpresa()`. (2) **Qué archivo lee**: `cargarDatosEmpresa()` pide al main `registro-estadistico:cargar-datos`; `buscarExcelRegistroEstadistico()` prefiere la subcarpeta **`ARL Colmena`**, toma el `.xls`/`.xlsx` **más reciente por `mtimeMs`** (ignora los temporales `~$`) y, si ahí no hay, toma el más reciente de la raíz del 3.2.3. Después reemplaza `DATA`, actualiza `moduleState.archivo`/`rutaArchivo` y `_finalizarCarga()` repinta filtros, tabla, tableros y el chip de la fuente. (3) **Al revés NO**: filtrar, ordenar, paginar o mirar la tabla en la interfaz **no escribe en el Excel** — no hay write-back ni ninguna escritura del módulo/lector sobre el archivo; "Exportar CSV" arma un CSV en memoria con las filas filtradas (Blob) y lo descarga aparte, sin tocar el Excel. (4) **Si el archivo cambia por fuera** (se edita en Excel o se copia a mano en la carpeta), la interfaz **no lo vigila** (no hay `fs.watch`): hay que apretar **"Actualizar"** (botón `kBtnRefresh`, "Actualizar datos desde archivo", que resetea filtros y llama a `cargarDatosEmpresa()`) o reabrir el módulo. (5) Si el IPC falla, la interfaz cae a `SAMPLE_DATA` (datos de muestra): no confundir eso con el archivo real.

**Lo que cazó el test (y no los ojos).** La prueba funcional arma el **portal real** medido (jsdom) y corre los scripts de verdad: los 8 combos con `required` en el envoltorio se llenan con "Todos", "Tipo de accidente" se habilita y se llena en la segunda pasada, los 4 opcionales NO se tocan, el calendario React elige `01/01/2016` y hoy sin tocar días grises, la fecha opcional no se abre, y la medición marca 8 combos y 2 fechas obligatorias de 12 y 3. Las mordidas M1-M10 muerden cada regla (borrar `saveCredentials`, `clearCredentials`, precargar la clave, filtrar obligatorios, filtrar fechas, navegar el calendario, rango del año en curso, leer `required`/estrella, elegir el mes React, detectar el `required` real).

**Verificación.** El test propio nuevo `main/test-arl-colmena-requeridos-credenciales-1237.js`: **35/35 checks + 10 mordidas**, con los checks A1-A4 (rango `01/01/2016` → hoy), B1-B6 (credenciales cifradas, en disco sin texto plano, estado devuelve usuario y clave, `recordar: false` borra, sin `recordar` no borra, rechazo con `recordar: false` borra), C1-C4 (el modal precarga usuario, precarga clave como password, marca "Recordar", envía usuario/clave/`recordar: true`), D1-D5 (jsdom Material) y E1-E6 (jsdom portal real). Los de la ARL siguen en verde: la 📦1236 en **24/24 + 3**, la 📦1235 en **19/19 + 3**, la 📦1234 en **12/12 + 3**, la 📦1233 en **29/29 + 5**, la 📦1232 en **29/29 + 5**, la 📦1231 en **38/38 + 6**, la 📦1230 en **59/59 + 5**, la 📦1229 en **42/42 + 4**, el premium del 3.2.3 en **24/24**, la paginación en **23/23** y la conciliación en **66/66**.

**Batería global.** **267 tests, 266 en verde, 1 con fallo — el de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete). **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Cerrar y volver a abrir la app** (el bridge y el módulo volvieron a cambiar) y probar: Gestión de la Salud → 3.2.3 → "Conectar con la ARL": el modal tiene que abrir con usuario y clave cargados si se marcó "Recordar"; conectar tiene que entrar, elegir el módulo, el contrato, medir el reporte, llenar **solo los 8 combos obligatorios** con "Todos" y las fechas **01/01/2016 → hoy**, buscar y exportar. (2) **Mirar el log**: `filtros de Material puestos: ...`, `filtros que quedaron vacios: 0 de 8 obligatorios (opcionales sin llenar: 4 de 12)`, `los que quedaron vacios: ...(opcional)`, `fechas que quedaron vacias: 0 de 2 obligatorias (opcionales sin llenar: 0 de 2)`, `boton Buscar: ...`, `boton Excel: ...`, `descarga capturada: ...`. (3) **La tabla**: al terminar la descarga tiene que refrescarse sola y el chip de la fuente tiene que decir el nombre del `.xls`/`.xlsx` de `ARL Colmena`; "Actualizar" tiene que releer el archivo más reciente; "Exportar CSV" solo baja un CSV de lo filtrado. (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1238 · El Excel recién descargado se lee y la tabla se actualiza sola

**Lo que pidió el owner.** Que, después de descargar el Excel, la app **lea ese documento y actualice los datos** de la tabla del 3.2.3 con los del archivo recién bajado (y que quede claro que la tabla no escribe en el Excel).

**Lo que encontró la medición (contra el código de Electron).** (1) **El final de una descarga en Electron se avisa con `done`, no con `updated`**: el evento `updated` solo trae `progressing` o `interrupted`; el `completed` llega en `item.once('done')`. El bridge escuchaba `updated` esperando `completed`, así que **nunca se enteraba de la descarga**: el archivo sí quedaba en disco, pero no se registraba, el export terminaba en timeout y el renderer nunca recibía el aviso con la ruta. (2) **La recarga no podía saber cuál era "el archivo nuevo"**: buscaba el `.xls` más reciente por `mtime` en la carpeta, así que con otro archivo más nuevo leía ese. (3) Y lo que más engañaba: **el simulador del test emitía `updated` con `completed`** (lo que Electron nunca hace), de modo que el test pasaba en verde con la app real rota.

**Lo que cambió.** (1) El bridge espera `item.once('done', ...)`: con `completed` registra el archivo (nombre, ruta, url), lo deja en la lista de descargas y avisa por `arl:estado-cambio` con la ruta; si el estado no es `completed`, lo dice en el log. (2) `buscarExcelRegistroEstadistico(submoduleDir, rutaPreferida)` lee **la ruta exacta** que le pasa el renderer (si existe, es `.xls`/`.xlsx` y no es un temporal `~$`); si no, cae al más reciente por `mtime` como siempre. (3) El módulo 3.2.3 recarga con esa ruta: `escucharEstadoArl()` (el aviso del bridge) y `exportarArl()` (cuando el export vuelve con éxito) llaman a `cargarDatosEmpresa(ruta)`, que repinta los filtros, la tabla, los tableros y el chip de la fuente. (4) `preload.js` y `main.js` llevan la ruta de punta a punta: `registroEstadisticoCargarDatos(companyName, ruta)` → `registro-estadistico:cargar-datos` con `{companyName, ruta}`.

**Lo que NO se tocó.** La base de datos (ni una escritura), el lector del Excel, la tabla del 3.2.3 (sigue de **solo lectura**: filtrar, ordenar o paginar **no** escribe en el Excel; "Exportar CSV" arma un CSV aparte, en memoria), el paso del contrato, los campos opcionales del reporte y la regla de fechas.

**Lo que cazó el test (y no los ojos).** El simulador de `DownloadItem` del test de la 📦1231 emitía `updated` con `completed`: **medía un comportamiento que Electron nunca tiene**. Ahora emite lo que emite Electron (`updated` → `progressing`, `done` → `completed`) y hay una mordida que lo comprueba.

**Verificación.** El test propio nuevo `main/test-arl-colmena-recarga-excel-1238.js`: **21/21 checks + 5 mordidas**, con pruebas funcionales (la descarga que termina en `done` se registra y avisa; la recarga lee la ruta exacta aunque otro archivo sea más nuevo; la tabla, el chip y el aviso muestran el Excel nuevo; "Actualizar" sigue recargando el más reciente). Los de la ARL siguen en verde: la 📦1237 en **35/35**, la 📦1236 en **24/24**, la 📦1235 in **19/19**, la 📦1234 en **12/12**, la 📦1233 en **29/29**, la 📦1232 en **29/29**, la 📦1231 en **38/38**, la 📦1230 en **59/59**, la 📦1229 en **42/42**, el premium del 3.2.3 en **24/24** y la paginación en **23/23**.

**Batería global.** **268 tests, 264 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Cerrar y volver a abrir la app** y probar el ciclo completo: "Conectar con la ARL" → entrar → elegir módulo → elegir contrato → los 8 combos obligatorios en "Todos", las fechas del 01/01/2016 a hoy y los 4 opcionales intactos → "Buscar" → el Excel baja a la subcarpeta `ARL Colmena` del 3.2.3 → **la tabla se actualiza sola** con los datos del archivo nuevo. (2) **El log dice el último paso**: `descarga capturada: <nombre> -> <ruta>` o `Excel descargado por la API: <ruta> (bytes)`. (3) Si la tabla no cambia, apretar **"Actualizar"** (lee el más reciente) y mirar si el aviso muestra la ruta. (4) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1239 · La ventana del portal se cierra sola y la app avisa que leyó el Excel

**Lo que pidió el owner.** Con la captura del portal en su modal de "¡Los registros en formato Excel se han descargado exitosamente!": *"realicé la función del boton de descargar excel y quedo en esta pantalla, debemos hacer que despues de descargar el excel antes o durantes el proceso de lectura del excel de la app ce sierre esta ventana en automantrico y la pantalla de la app envie un mensaje para uqeindique que la app leyo elexcel y se actualizo la tabla"*.

**Lo que encontró la medición.** (1) La descarga **sí** funcionaba (el log del 19-dic: `Excel descargado por la API: ...\\ARL Colmena\\ReporteEventosEmpresaAT (8).xls (174692 bytes)`) y las fechas y los obligatorios también (la captura del owner: `01/01/2016` y `19/12/2026`, los 8 en "Todos" y los 4 opcionales en "Selecciona una opción"). Lo que quedaba era de **experiencia**: el portal deja pegado su modal de "descargado" y el owner tenía que cerrarlo a mano; y el aviso de la app decía "Excel descargado", que no dice si la app **leyó** el archivo ni si la tabla ya quedó con los datos nuevos.

**Lo que cambió.** (1) **La ventana del portal se cierra sola** cuando el Excel **ya está en disco** (`_cerrarVentanaPortal`, desde el `done` con `completed` y también en el camino de la API): el portal ya cumplió y su modal no queda esperando. Si la descarga se cancela o falla, la ventana **se queda** (el owner tiene que ver qué pasó). (2) **Al cerrarla, la sesión sigue**: la ventana se suelta antes de cerrarla para que su propio manejador `closed` no ponga el estado en "cerrado" (las cookies viven en la partición persistente, así que el siguiente export no vuelve a pedir la clave). (3) **El aviso dice que la app leyó el Excel**: `Excel leído y tabla actualizada (N registros)`, con la ruta del archivo en el detalle (el dato que ya se mostraba) y el botón de abrir la carpeta. Ese aviso sale **solo** cuando la lectura viene de una descarga: al abrir el módulo no se molesta al owner con un aviso.

**Lo que NO se tocó.** La base de datos (ni una escritura), el lector del Excel, la tabla del 3.2.3 (sigue de solo lectura), el paso del contrato, los campos opcionales del reporte y la regla de fechas.

**Lo que cazó el test (y no los ojos).** Al principio el aviso de lectura se comió la ruta del archivo (el detalle paso a ser una frase) y eso rompio dos checks de la 📦1238 (que miran la ruta en el detalle): en vez de re-apuntarlos, el aviso se ajusto para que **la ruta se quede en el detalle** y el conteo vaya en el titulo — ningun check viejo hubo que tocar (§7.3).

**Verificación.** El test propio nuevo `main/test-arl-colmena-cierre-aviso-1239.js`: **12/12 checks + 3 mordidas** (la descarga que termina cierra la ventana una sola vez; la cancelada **no** la cierra; el aviso dice lo que leyó y cuántos registros; al abrir el módulo sin descarga no hay aviso). La 📦1238 sigue en **21/21** y los demás de la ARL en verde: la 📦1237 en **35/35**, la 📦1236 en **24/24**, la 📦1235 en **19/19**, la 📦1234 en **12/12**, la 📦1233 en **29/29**, la 📦1232 en **29/29**, la 📦1231 en **38/38**, la 📦1230 en **59/59**, la 📦1229 en **42/42**, el premium del 3.2.3 en **24/24** y la paginación en **23/23**.

**Batería global.** **270 tests, 266 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete), `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52] (3 falsos rojos del runner, que cuenta las mordidas como checks rojos). Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo: el runner no puede confirmar cuántos checks corrieron): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js`, `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner autorizó el commit **y el push** de esta tanda (19-dic-2026): el commit de código es `d4a601a3` (28 archivos) y el de documentación va encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` va con esos dos commits.

**Cola para la próxima jornada.** (1) **Cerrar y volver a abrir la app** y probar el ciclo completo: "Descargar Excel de la ARL" → la app entra, elige módulo y contrato, llena los 8 obligatorios, pone las fechas → "Buscar" → el Excel baja → **la ventana del portal se cierra sola** → en el 3.2.3 aparece el aviso "Excel leído y tabla actualizada (N registros)" y la tabla ya está con los datos nuevos. (2) Si la ventana **no** se cierra, el log dice si la descarga se capturó (`descarga capturada: ...`) o si no (`descarga SIN captura`). (3) El resto de la cola, sin cambios, queda en el "Estado de cierre" de abajo.

### 📦1240 · El cierre al final del export, la API desempaquetada y el error legible

**Lo que pidió el owner.** Después de probar el botón "Descargar Excel de la ARL" en la app real (19-dic, 11:03-11:05): *"primero había salido un mensaje en verde que se había descargado el excel y después salió este mensaje en rojo, también comparto los logs de la consola de la aplicación que muestran alertas revisa y corrige"*. La consola del renderer mostraba `[3.2.3] IPC error, usando datos de muestra: Object` (4 veces) y el aviso rojo del 3.2.3.

**Lo que encontró la medición (contra el log real y los archivos en disco).** (1) El log del main (19-dic 11:04) muestra la secuencia rota: `descarga capturada: ReporteEventosEmpresaAT.xls -> ...(11).xls` (11:04:10.316) → `ventana del portal cerrada: el Excel ya esta en disco y la sesion sigue` (11:04:11.119) → `boton Excel: {"ok":false,"motivo":"Object has been destroyed"}` (11:04:12.992) → `el boton de Excel no salio: se pide el archivo por la API (medida)` (11:04:13.115) → `Excel descargado por la API: ...(12).xls (174692 bytes)` (11:04:14.414). La ventana se cerraba **en medio del clic en "Excel"** (el cierre de la 📦1239 estaba en el `done`, que llega antes de que el export termine) → el clic se caía → el flujo caía al respaldo de la API → **el Excel se descargaba dos veces**. (2) El archivo de la API pesa 174.692 bytes y su magic es `7b22627974657322` (= `{"bytes"`): **es un JSON, no un Excel**. El del navegador (131.008 bytes, magic `d0cf11e0a1b11ae1`, OLE2) sí lo es, y el base64 del JSON decodifica a esos mismos 131.008 bytes: son el MISMO archivo. Como se guardaba el sobre, el lector respondía `NO_RECONOCIDO` ("No encontré una fila de encabezados que entienda. Hojas revisadas: Sheet1") → mensaje rojo. (3) El `String(result.error)` del renderer convertía el `{code, message}` del IPC en "[object Object]".

**Lo que cambió.** (1) El cierre de la ventana del portal se movió **al final del export**: el `done` solo cierra si **no hay export en curso** (`_exportEnCurso`), y el cierre de verdad pasa cuando el flujo termina y ya nadie usa la ventana (la descarga manual, sin export, sigue cerrándola: es el comportamiento de la 📦1239). El flujo se separó en `exportarReporte` (envoltorio: prende la bandera y la apaga en el `finally`) y `_exportarReporteFlujo` (el flujo). (2) `_descargarPorApi` **desempaqueta el JSON** de la API antes de guardar (`_esJsonBuffer`, `_desempaquetarExcelJson`, `_pareceExcelBin`) y el log dice que lo desempacotó; si lo que llega no es un Excel, se avisa el motivo. (3) El **lector** (`utils/registroEstadisticoExcel.js`) tolera el JSON: `_leerLibroExcel` lo desempaqueta y lee el Excel de verdad, así que el archivo (12) que ya quedó en la carpeta se lee bien. (4) El módulo 3.2.3 usa `_textoError(error)` (consola y aviso) y **no relee** el archivo que acaba de leer (`ultimaRutaLeida`), así que el aviso que queda es el de la lectura.

**Lo que NO se tocó.** La base de datos (ni una escritura), la tabla del 3.2.3 (sigue de solo lectura), el paso del contrato, los 8 combos obligatorios y los 4 opcionales del reporte, la regla de fechas (01/01/2016 → hoy) y el endpoint medido de la API.

**Lo que cazó el test (y no los ojos).** (1) El simulador del portal tenía que **reproducir el tiempo real del clic**: en la app el clic en "Excel" tarda (~1,2 s) y la descarga arranca a los ~300 ms, así que el cierre de 800 ms caía EN MEDIO del clic. Con el clic simulado como instantáneo, el bug ni siquiera se podía ver. (2) La API se probó contra un **servidor local** que devuelve el JSON medido, y se corrigió la URL del endpoint **derivándola del propio bridge** (escribirla a mano se prestaba para erratas). (3) Los scripts del portal son *template literals* con variables del módulo (`${HOST_B2C}`): no se pueden copiar sueltos, hay que leerlos **desde el ámbito del bridge** (el test expone `module.exports.__test`).

**Verificación.** El test propio nuevo `main/test-arl-colmena-json-cierre-1240.js`: **26/26 checks + 4 mordidas**, con pruebas funcionales (la ventana no se cierra durante el export; el export no se cae con "Object has been destroyed"; el archivo se descarga una sola vez; al terminar la ventana se cierra; la descarga manual sigue cerrándola; la API guarda un Excel real que el lector lee; el lector lee el Excel normal y el que viene en un JSON; el error del IPC sale con su mensaje). Checks re-apuntados, nunca borrados: el A4 y el M1 de la 📦1239, el F1 de la 📦1232 y el B3 de la 📦1234 (el flujo del export ahora vive en `_exportarReporteFlujo`).

**Batería global.** **269 tests, 265 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** solo si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Cerrar y volver a abrir la app** y probar el ciclo completo: "Descargar Excel de la ARL" → la app entra, elige módulo y contrato, llena los 8 obligatorios, pone las fechas → "Buscar" → el Excel baja **una sola vez** → **la ventana del portal se cierra sola al terminar** (no en medio del clic) → en el 3.2.3 aparece "Excel leido y tabla actualizada (N registros)" **sin** mensaje rojo, y la tabla muestra los datos del Excel. (2) Revisar el archivo (12) que ya quedó en la carpeta `ARL Colmena` (es el JSON de la API): ahora el lector lo entiende, pero conviene borrarlo para que la próxima descarga sea del navegador. (3) Si vuelve a salir un aviso rojo, la consola del renderer ahora dirá el mensaje real (no "[object Object]"), y eso es lo que hay que mandar.

### 📦1241 · El Tablero Estadístico dice la verdad: la severidad, los meses, los años y la base de los índices

**Lo que pidió el owner.** *"REVISA LA SECCIÓN DE TABLERO ESTADISTICO PARA VALIDAR DOS CVOSAS, 1 COHERENCIA CON LOS DATOS DE LA TABLA Y REVISION DE COMPORTAMIENTO Y ESTRUCTURA DE CARDS Y GRAFICOS, UTILIZA LA SKILL DE IMPECABLE, VALIDA QUE LAS CARDS Y GRAFICAS SEAN MODERNAS A CORDE CON LO RECIEN IMPLEMENTADO"* (19-dic-2026). Dos cosas: que el tablero refleje exactamente los datos de la tabla y del Excel de la ARL, y que las cards y las gráficas estén al día con lo recién implementado (la integración de la ARL, 📦1229-1240), revisadas con la skill `impeccable`.

**Lo que encontró la medición (contra el código, no contra la impresión).** (1) La gráfica **"Distribución por Severidad"** pintaba `countBy(data, 10)` — el índice 10 es **Estado** (Cerrado/Abierto), no el 9 (Severidad): la leyenda decía "74 Cerrado / 3 Abierto" donde el título prometía severidades. (2) El KPI **"Tasa por Mes"** contaba los meses **por nombre** (`new Set(data.map(r => r[2]))`): con 8 años de datos el denominador daba 12 y la tasa salía **6,4 eventos/mes** en vez de **1,5** (77 eventos en 50 año-mes). (3) Las alertas comparaban el pico mensual contra `data.length / 12` (6,4 × 1,8 = 11,6): el pico real (4 eventos en diciembre de 2016) **nunca** se resaltaba, y con el Excel de la ARL (49 eventos) el panel quedaba mudo. (4) Los años se comparaban en orden de **cantidad**: el texto podía decir "aumento significativo... incremento del **-58%**". (5) El SG-SST usaba `200000 * numYears` H-H (**1.000 H-H por trabajador/año**) y `baselineWorkers = 200` **escritos en el código y nunca mostrados**, y los **días perdidos se deducían de la severidad** (Alta=1, Leve=3, Severo=15) ignorando la columna **"Días IT"** (índice 18) que el archivo sí trae: el IFA salía **46,88 ("Crítico")** sobre una base inventada. (6) Las ocho gráficas tenían los **colores de serie escritos a mano** (`#2057b8`, `#1bb888`...): el módulo sí se remapeaba al tema oscuro, las series no → barras oscuras sobre fondo oscuro. (7) El panel de alertas usaba **emojis como sistema de iconos** y un cuarto nivel con un naranja fuera de la paleta canónica (§4). (8) "Distribución Mensual" tenía **umbrales absolutos** (10 y 6): con los datos reales ninguna barra se resaltaba nunca.

**Lo que cambió.** (1) La gráfica de severidad usa el índice **9** y el color de cada severidad es **semántico** (Muy leve verde, Leve azul, Alta inmediata ámbar, Severo rojo). (2) El KPI "Tasa por Mes" cuenta **año-mes**; las alertas de pico comparan contra el promedio de los meses **con datos** y dicen el año y el mes; los años se comparan en orden **cronológico**. (3) Los índices SG-SST usan los **Días IT reales** (si el archivo no los trae, el IG dice "sin dato"), la jornada de referencia de **1.920 H-H/año** (48 h/semana × 40 semanas) y una **base visible y ajustable**: el owner escribe el número real de trabajadores expuestos (emergente, guardado en el equipo) y los índices se recalculan. (4) Los colores de todas las series salen de los **tokens** del tema (`tok()` / `palette()`), como los ejes, la leyenda y la rejilla. (5) "Distribución Mensual" usa umbral **relativo** (1,5× el promedio en rojo, por encima del promedio en ámbar) y lo explica en una nota. (6) El panel de alertas usa **iconos SVG** y **tres niveles** con la paleta canónica; los "2 eventos" se topan a cinco y el resto queda resumido. (7) El filtro del tablero que se llamaba "Tipo Evento" ahora se llama **"Evento"** (filtraba el AT/EL, no "Propios del trabajo / Deportivo").

**Lo que NO se tocó.** La base de datos (ni una escritura), el lector del Excel, la tabla del 3.2.3 (sigue de solo lectura), el contrato de 19 columnas, los índices del 3.1.1 (reportes de accidentes), la paleta del shell (PROMPT §4) y la estructura de la barra de filtros.

**Lo que se reportó y NO se tocó (decisión del owner).** La tabla tiene SU juego de filtros (búsqueda + año + severidad + evento + ciudad) y el tablero tiene el suyo (desde/hasta + ciudad + evento + severidad): son dos, y el tablero puede estar mostrando un subconjunto distinto del que se ve en la tabla. **Unificarlos es un rediseño** (toca la tabla y el tablero) y no se hizo sin la decisión del owner.

**Lo que cazó el test (y no los ojos).** (1) El test tiene que correr el módulo **de verdad** (jsdom con el Chart.js simulado): un check que solo mira el texto del código no ve que la gráfica muestra el Estado en vez de la Severidad. (2) Los **datos esperados no se inventan en el test**: se leen del propio `SAMPLE_DATA` del módulo, así que el test mide contra la misma fuente que la app. (3) El editor de la base es **emergente**: arranca cerrado, y el test lo abre, lo pre-llena, lo aplica y comprueba que el IFA se recalcula y que el dato queda guardado.

**Verificación.** El test propio nuevo `main/test-registro-estadistico-tablero-1241.js`: **55/55 checks + 5 mordidas**, con pruebas funcionales (la severidad trae las severidades y suma los 77 eventos; la tasa vale 1,5 y no 6,4; las alertas van en orden cronológico y sin incrementos negativos; sin "Días IT" el IG muestra "—" y con "Días IT" se calcula; la base se ve, se ajusta y queda guardada; en tema oscuro las series salen de la paleta oscura; la gráfica mensual resalta; el panel usa SVG y no emojis; no hay cards anidadas y la barra de acento es superior). Las **mordidas** muerden: índice 10, meses por nombre, color escrito a mano, 1.000 H-H/año y años sin ordenar. Check re-apuntado, nunca borrado: el del premium que exigía `Chart.defaults.color = _isDark` ahora apunta al patrón nuevo (los defaults salen de los tokens y la paleta oscura declara esos tokens) y se agregó el de las series. Los de la ARL siguen en verde: la 📦1240 en **26/26**, la 📦1239 en **12/12**, la 📦1238 en **21/21**, la 📦1237 en **35/35**, la 📦1236 en **24/24**, la 📦1235 en **19/19**, la 📦1234 in **12/12**, la 📦1233 en **29/29**, la 📦1232 en **29/29**, la 📦1231 en **38/38**, la 📦1230 en **59/59**, la 📦1229 en **42/42**, el premium del 3.2.3 en **25/25** y la paginación en **23/23**.

**Batería global.** **273 tests, 269 en verde, 4 con fallos**: `test-cache-bust-anexos-1083.js` [0/0], `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38], `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js`, `test-visor-carga-892.js`. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit** de esta tanda: el código está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47: una anotación no cita su propio hash). El **push** a `origin/Dev-Port` solo se hace si el owner lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Probar en la app** (el pendiente de la 📦1240 sigue abierto): reiniciar la app → 3.2.3 → "Descargar Excel de la ARL"; debe bajar **un solo** archivo, la ventana del portal cerrarse **al final** y salir "Excel leido y tabla actualizada (N registros)" sin rojo; borrar el `ReporteEventosEmpresaAT (12).xls` (el JSON viejo) de `ARL Colmena`. (2) En el Tablero: mirar la gráfica de severidad (ahora severidades, con color por nivel), el KPI "Tasa por Mes", las alertas (picos con año y mes, aumentos en orden cronológico) y la base de los índices: **poner el número real de trabajadores** con "Ajustar base" y ver cómo cambian el IFA, el IG y la proporción de accidentabilidad. (3) Verificar el **tema oscuro** (el botón de tema del shell): las barras tienen que cambiar de color con el fondo, no quedar oscuras. (4) **Decisión pendiente del owner**: unificar los dos juegos de filtros (tabla y tablero) o dejarlos como están.

### 📦1242 · Las cards y las gráficas del Tablero con el lenguaje de Gestión Humana

**Lo que pidió el owner.** *"MODERNIZA LAS GRAFIAS Y CARDS COMO LAS TENEMOS EN RECURSOS HUMANOS"* (19-dic-2026), en la cola de la 📦1241 (que había dejado el tablero con los datos correctos pero con el look viejo: KPI con barra de acento, índices SG-SST con su propia pinta, donuts con la leyenda de Chart.js abajo y encabezados de card sin bajada).

**Lo que encontró la medición (contra el código, no contra la impresión).** (1) La referencia está en el repo y se MIDIO antes de escribir una línea: `modules/gestion-humana/shared/kpi-cards.js` + `shared/kpi-cards.css` (la card v2: card EXTERNA de tono suave con la INTERNA dentro, rótulo en versalitas, cifra grande, **chip** y **curva** SVG) y `modules/gestion-humana/dashboard/index.css` (`.db-chart-card`: blanca, borde, radio 0.5rem, **sin sombra**, encabezado con `h3` + `p`, y el donut con la **leyenda al lado**). (2) El 3.2.3 no tenía nada de eso: sus KPI eran una barra de acento lateral + rótulo con SVG en línea, los tres índices SG-SST eran una lista con borde superior de color, y los dos donuts usaban la leyenda de Chart.js (abajo, en el gráfico). (3) La card de recomendaciones tenía la **barra de acento lateral** de 4px (anti-patrón de la skill `impeccable`) y los encabezados no tenían bajada.

**Lo que cambió.** (1) Las ocho KPI son **cards v2**: la externa de tono suave con la interna dentro, y dentro el rótulo, la cifra, el **chip** (qué dice del dato) y la **curva** (la evolución de esa cifra año por año). (2) Los tres índices SG-SST son las mismas metric cards y su estado (Aceptable / Moderado / Crítico / Sin base) va en el chip. (3) La card del tablero es **plana** (borde, sin sombra), el encabezado lleva **bajada** (`h3` + `p`) y el **icono en un cuadro de tono**, y se quitó la barra de acento lateral de las recomendaciones. (4) Los dos donuts llevan la **leyenda al lado** (HTML, con el nombre, el valor y los MISMOS colores que la figura) en vez de la de Chart.js. (5) Las barras: puntas redondeadas, rejilla y ejes con los tokens del tema, contenedor con alto fijo. Se replicó el LENGUAJE con los tokens del propio módulo (`--k-*`), **sin** copiar las clases `gh-*` y **sin** tocar la paleta del shell (§4).

**La leccion: el tono del chip y el de la curva son COSAS DISTINTAS.** El chip lo pone el DATO (si el total subió, rojo; si no hay periodo anterior, neutro) y la curva tiene el TONO DE LA CARD (su identidad, como en Gestión Humana). Con un solo modificador, tres de las ocho KPI quedaban grises y muertas. Son dos: `--{tono}` para el chip y `--curva-{tono}` para la curva.

**La leccion: un canvas con ancho intrinseco INFLA la columna.** El `<canvas>` de Chart.js tiene un ancho intrínseco (el atributo `width`): dentro de un grid eso cuenta como ancho mínimo y la columna crecía. El contenedor del gráfico ahora tiene **alto fijo** (260px, para que Chart.js lo mida bien) y el canvas va en **absoluto** (`position: absolute; inset: 0`), así que no aporta al ancho mínimo; los items de los grids llevan `min-width: 0`.

**La leccion: una captura recorta, el ancho SE MIDE.** La primera revisión ("el tablero se desborda en horizontal") salió de mirar el pantallazo del panel del navegador: el panel recorta a 1.051 px de un viewport de 1.280 px y la última card quedaba cortada. Al **medir** (`window.innerWidth` = 1.280, `document.documentElement.scrollWidth` = 1.265, cards de 593 px, canvas de 555×260) no había desbordamiento: era la captura. Se midió antes de tocar el código.

**Lo que NO se tocó.** La base de datos, el lector del Excel, la tabla del 3.2.3, el contrato de 19 columnas, **los datos de las gráficas** (cambia la presentación, no la información), la paleta del shell, los tokens de los otros módulos y la barra de filtros.

**Lo que cazó el test (y no los ojos).** (1) El chip, la curva y la leyenda se comprueban en el DOM que pintó el módulo de verdad (jsdom con el Chart.js simulado), no leyendo el texto del código: que la leyenda tenga los MISMOS colores que la figura y que en tema oscuro se mantiene la coherencia son cosas que solo se ven mirando lo que se pintó. (2) Las **mordidas** muerden: la leyenda vacía, el chip que desaparece, la card sin la interna, la curva borrada y el donut que vuelve a la leyenda de Chart.js. (3) Checks re-apuntados, nunca borrados (§7.3): en el test de la 📦1241 los selectores de las KPI y de los índices, los dos checks de la barra de acento (que ya no existe) y la mordida del color escrito a mano; en el premium el check del radio de las tarjetas y el del `color-mix` de los chips.

**Verificación.** El test propio nuevo `main/test-registro-estadistico-cards-v2-1242.js`: **34/34 checks + 5 mordidas**. El de la 📦1241 sigue en **55/55**, el premium del 3.2.3 en **26/26** (se agregó el check de las cards v2) y los de la ARL en verde: la 📦1240 en **26/26**, la 📦1239 en **12/12**, la 📦1238 en **21/21**, la 📦1237 en **35/35**, la 📦1236 en **24/24**, la 📦1235 en **19/19**, la 📦1234 en **12/12**, la 📦1233 en **29/29**, la 📦1232 en **29/29**, la 📦1231 en **38/38**, la 📦1230 en **59/59**, la 📦1229 en **42/42** y la paginación en **23/23**. La vista previa (`%TEMP%\ka-1242-fit-claro.html` y `%TEMP%\ka-1242-fit-oscuro.html`) se abrió en el Browser: el tablero se ve bien en claro y en oscuro.

**El commit y el push.** El owner todavía **no ha autorizado el commit**: el código (la 📦1241 y la 📦1242) está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47). El **push** a `origin/Dev-Port` solo si el owner lo dice ("pushea").

**Batería global.** **273 tests, 269 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**Cola para la próxima jornada.** (1) **Probar en la app** (el pendiente de la 📦1240 sigue abierto): reiniciar la app → 3.2.3 → "Descargar Excel de la ARL"; debe bajar **un solo** archivo, la ventana del portal cerrarse **al final** y salir "Excel leido y tabla actualizada (N registros)" sin rojo; borrar el `ReporteEventosEmpresaAT (12).xls` (el JSON viejo) de `ARL Colmena`. (2) En el Tablero: mirar las ocho KPI (chip + curva), los tres índices SG-SST (con su estado en el chip), los dos donuts (con la leyenda al lado) y **poner el número real de trabajadores** con "Ajustar base" para ver cómo cambian el IFA, el IG y la proporción de accidentabilidad. (3) Verificar el **tema oscuro**: las barras y las curvas tienen que cambiar de color con el fondo, no quedar oscuras. (4) **Decisión pendiente del owner**: unificar los dos juegos de filtros (tabla y tablero) o dejarlos como están.

### 📦1243 · La muestra deja de colarse sola y queda marcada en pantalla

**Lo que pidió el owner.** *"UNA PREGUNTA ¿ESTO ES INFORMACIÓN DE EJEMPLO? ¿SÍ ES EJEMPLO LO PODEMOS ELIMINAR YA QUE ESTAMOS LEYENDO INFORMACIÓN DEL EXCEL? VALIDA ANTES DE REALIZAR CUALQUIER ACCIÓN"* (19-dic-2026), sobre el bloque `SAMPLE_DATA` del módulo 3.2.3 (con captura de pantalla). La pregunta era si esos registros eran de ejemplo y si se podían borrar ya que el módulo lee el Excel de verdad.

**Lo que encontró la medición (contra el código, no contra la impresión).** (1) `SAMPLE_DATA` son **77 registros de 2016 a 2024** que entraron con el módulo original (📦291, 16-abr-2026). (2) **No son datos inventados**: son filas **reales** del Excel de la empresa — nombres, cédulas y descripciones de accidentes reales ("LA EMPLEADA SE ENCONTRABA LIMPIANDO UN TECHO CON UNA ESCOBA"). O sea: lo que el owner intuía era cierto, en pantalla parecían los datos de su cliente y no lo eran. (3) Se cargaban en **cuatro caminos**: sin la API de Electron (la maqueta del navegador y los tests), **cuando la lectura del Excel fallaba**, cuando la lectura lanzaba excepción, y con el botón "Cargar datos de muestra" del estado vacío. (4) Borrarla tal cual rompía tres cosas: el botón de muestra se quedaba sin qué cargar, una lectura fallida dejaba la tabla vacía en vez de mostrar 77 filas ajenas, y **los tests** (la 1241 lee ese bloque del módulo para calcular lo que espera: 77 eventos, 50 año-mes, IFA 24,41; la 1230 extrae las 77 filas para verificar el contrato de 19 columnas) se quedaban sin su fuente.

**Lo que decidió el owner.** *"Solo como demo, marcada y sin respaldo"*: la tabla y el tablero muestran **solo lo que hay en el Excel**; si la lectura falla, la tabla queda **VACÍA** con el aviso; la muestra se carga únicamente si el owner aprieta "Cargar datos de muestra", y mientras está en pantalla se dice de forma **permanente**.

**Lo que cambió.** (1) Los dos caminos de error (IPC y excepción) ya no cargan la muestra: `DATA = []` y el estado vacío. (2) El aviso de error dice "la tabla queda vacía (no se muestran datos de muestra)" en vez de "se muestran datos de muestra". (3) Nuevo `_pintarMarcaMuestra()`: el chip **"DATOS DE MUESTRA"** en el encabezado (visible en las dos pestañas, con icono SVG) y la fuente de la tabla ("Fuente: DATOS DE MUESTRA (no es el Excel de la empresa)"). Con los datos del Excel la marca desaparece. (4) La muestra **no se borró**: se queda como demo explícita (y los tests siguen midiendo contra la misma fuente que la app).

**Lo que NO se tocó.** El contrato de 19 columnas, el lector del Excel, la base de datos, los datos de las gráficas, la paleta del shell y el contenido de la muestra (los 77 registros son los mismos: solo cambia **cuándo** se muestran y **que se diga**).

**Lo que cazó el test (y no los ojos).** (1) El test tiene que correr el módulo **de verdad** y **provocar el fallo**: se le da una API que devuelve error y otra que lanza excepción, y se mira la tabla (no el texto del código). (2) La mordida del respaldo automatico: si vuelve `DATA = SAMPLE_DATA.slice()`, el badge de la tabla deja de estar en 0 y el test lo ve. (3) La mordida de la marca: si el chip deja de pintarse, el test lo ve.

**Verificación.** El test propio nuevo `main/test-registro-estadistico-muestra-1243.js`: **15/15 checks + 2 mordidas**. Los de la 📦1241 en **55/55**, la 📦1242 en **34/34**, el premium del 3.2.3 en **26/26** y toda la familia de la ARL en verde. La vista previa (`%TEMP%\ka-1242-fit-claro.html` y `%TEMP%\ka-1242-fit-oscuro.html`) muestra el chip en claro y en oscuro.

**El commit y el push.** El owner todavía **no ha autorizado el commit**: el código (las rondas 📦1241, 📦1242 y 📦1243) está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47). El **push** a `origin/Dev-Port` solo si el owner lo dice ("pushea").

**Batería global.** **273 tests, 269 en verde, 4 con fallos — los 4 de siempre**: `test-cache-bust-anexos-1083.js` [0/0] (real y preexistente: falla por el token del visor de anexos, sin relación con este paquete) y 3 falsos rojos del runner, que cuenta las mordidas como checks rojos: `test-evaluacion-inicial-cards-v2.js` [4/55], `test-gestion-integral-cards-v2.js` [3/38] y `test-verificacion-cards-v2.js` [6/52]. Además 4 tests quedaron SIN RESUMEN (no cuentan como fallo): `test-copasst-tema-890.js`, `test-init-order-bug.js`, `test-responsable-tema-891.js` y `test-visor-carga-892.js`. **Cero regresiones.**

**Cola para la próxima jornada.** (1) **Probar en la app** (el pendiente de la 📦1240 sigue abierto): reiniciar la app → 3.2.3 → "Descargar Excel de la ARL"; debe bajar **un solo** archivo, la ventana del portal cerrarse **al final** y salir "Excel leido y tabla actualizada (N registros)" sin rojo; borrar el `ReporteEventosEmpresaAT (12).xls` (el JSON viejo) de `ARL Colmena`. (2) Comprobar que el chip **"DATOS DE MUESTRA"** NO aparece cuando el Excel se leyó bien, y que SÍ aparece si se aprieta "Cargar datos de muestra" con la tabla vacía. (3) En el Tablero: mirar las ocho KPI (chip + curva), los tres índices SG-SST (con su estado en el chip), los dos donuts (con la leyenda al lado) y **poner el número real de trabajadores** con "Ajustar base". (4) Verificar el **tema oscuro**: las barras y las curvas tienen que cambiar de color con el fondo. (5) **Decisión pendiente del owner**: unificar los dos juegos de filtros (tabla y tablero) o dejarlos como están.

### 📦1244 · La demo del 3.2.3 desaparece: los datos del cliente salen del código

**Lo que pidió el owner.** *"SIGO VIENDO ESOS DATOS EN LA FUNCION DE CONST SAMPLE_DATA NO DIGIMOS LO QUE LO IBAMOS A ELIMINAR"* (19-dic-2026), señalando el diff del `registro-estadistico.js`.

**Lo que encontró la medición (contra el código, no contra la impresión).** (1) Los 77 registros de `SAMPLE_DATA` eran **filas REALES del Excel del cliente** (nombres, cédulas y descripciones de accidentes reales), no datos inventados: se copiaron del archivo de la empresa cuando entró el módulo original (📦291). (2) Los usaban **cuatro caminos** de la app y **cinco tests** (el de paginación exige más de 50 filas). (3) El test de la ARL (📦1230) también traíaa una fila real ("Amanda Molina Molina", CC 22510033) como valor esperado del lector.

**Lo que decidió el owner.** *"Elimino la demo completa"*: sin datos de ejemplo, sin botón y sin marca. El 3.2.3 muestra **solo lo que hay en el Excel** (el de la ARL o el de la empresa).

**Lo que cambió.** (1) El bloque `SAMPLE_DATA` salió del módulo (1.974 → 1.842 líneas). (2) Sin la API de Electron la tabla queda **VACÍ}A**, igual que cuando la lectura falla. (3) Se fueron el botón "Cargar datos de muestra", el chip "DATOS DE MUESTRA", la marca en la fuente, el estado `usingSampleData`, la API `isUsingSampleData` y las reglas de CSS; el manifiesto del módulo ya no anuncia un fallback a datos de muestra. (4) El estado vacío apunta a la ARL. (5) **Los tests tienen sus propios datos**: el fixture nuevo `tests/registro-estadistico/fixtures/datos-demo-3-2-3.js` con **56 filas INVENTADAS**; y el test de la ARL ya no usa la fila real del cliente.

**Lo que NO se tocó.** El lector del Excel, el contrato de 19 columnas, la base de datos, la tabla, el Tablero Estadístico entero, la paleta y la conexión con la ARL.

**Lo que cazó el test (y no los ojos).** Al quitar el camino **síncrono** apareció un defecto real: la lectura del Excel es **asíncrona**, así que una lectura vieja podía pintar encima de la nueva al reabrir la pantalla. El módulo ya tenía el guard de sesión del resize; ahora la carga también lo consulta.

**Verificación.** El test propio nuevo `main/test-registro-estadistico-sin-demo-1244.js`: **20/20 checks + 2 mordidas**. Los del 📦1241 en **55/55**, los del 📦1242 en **34/34**, el de la ARL (📦1230) en **60/60**, el premium del 3.2.3 en **26/26** y la paginación en **23/23**. Las tres vistas previas se vieron en el Browser.

**Batería global.** **273 tests, 269 en verde, 4 con fallos — los 4 de siempre** (los mismos de la 📦1241: `test-cache-bust-anexos-1083.js` [0/0] y los tres falsos rojos del runner), más 4 tests SIN RESUMEN. **Cero regresiones.**

**El commit y el push.** El owner todavía **no ha autorizado el commit**: el código (las rondas 📦1241, 📦1242, 📦1243 y 📦1244) está en el working tree, verificado y **sin commitear** (§5.1). Cuando lo autorice, el commit de código va primero y el de documentación encima (§5.47). El **push** solo si el owner lo dice ("pushea").

### 📦1245 · La validación: ¿la app sabe con qué empresa trabaja y elige esa en la ARL?

**Lo que preguntó el owner.** *"OK PERFECTO UNA CONSULTA LA APP PUEDE IDENTIFICAR SI LA APP ESTA TRABAJANDO CON TEMPOACTIVA O CUALQUIER OTRA Y ESTAMOS REALIZANDO LA ACTUALIZACIÓN EN LA ARL IDENTIFICARA TAMBIEN LA EMPRESA Y SELECCIONARA LA EMPRESA CORRESPONDIENTE CON LA QUE ESTA TRABAJANDO LA APP CIERTO? VALIDALO"* (19-dic-2026), al cerrar la tanda de las 📦1216-1244.

**Lo que encontró la medición (contra el código, no contra la impresión).** La respuesta es **sí en los tres puntos** en que la empresa entra al flujo, y al final hay **una laguna**:

1. **La empresa activa.** Al elegirla, `renderer.js` la deja en `window.currentCompany`. El 3.2.3 la lee con `getCurrentCompany()` (cuatro respaldos: `rendererState.selectedCompany` → `currentModule.company` → `#company-name` → `localStorage`) y la **muestra** en el chip del encabezado (`#kCompanyName`).
2. **La carpeta de destino.** `prepararDestinoArl()` pide la carpeta por empresa y `carpetaRegistroEstadistico()` la busca en `config.companyPaths` (sin distinguir mayúsculas): devuelve `<raíz de la empresa>\3. Gestión de la Salud\3.2.3` y de ahí la subcarpeta `ARL Colmena`. El Excel que baja el portal queda en la carpeta de **esa** empresa.
3. **El contrato del portal.** `SELECCIONAR_CONTRATO(empresa)` normaliza el nombre (sin acentos, mayúsculas, solo alfanuméricos) y exige que la etiqueta del contrato **lo contenga**. Si hay varios contratos y ninguno coincide, el bridge **no adivina**: devuelve `ningun contrato coincide con la empresa X` con la lista de los que sí vio. Salvedad: si el portal muestra **un solo** contrato, lo toma (no hay ambigüedad posible). Y si el botón de Excel no aparece, el archivo se pide por la API **solo con el contrato medido** (`contrato.ok && contrato.numero && contractId`): el comentario del propio código dice *"el archivo podría traer los datos de otra empresa"*.
4. **La laguna: el contenido del Excel no se contrasta.** El archivo de la ARL trae la columna **"Razón Social"** y **"Contrato"**, y el lector **las descarta** (salen en el aviso "columnas que no se usan en la tabla"). Nadie las compara con la empresa activa: si un archivo de otra empresa quedara en la carpeta, el 3.2.3 lo mostraría como propio, sin aviso.

**Lo que se midió en el equipo del owner.** (1) La config real tiene **cinco empresas** (`Tempoactiva`, `Temposum`, `Aseplus`, `Asel`, `Cootracom`), cada una con su propia raíz. (2) El Excel de la ARL de Aseplus dice, en **las 50 filas**: `Razón Social = ASEPLUS CARIBE SAS` y `Contrato = 1074911`. (3) En `ARL Colmena` de Aseplus hay **dos `.xls` reales** (cabecera OLE2), **ningún JSON**: `ReporteEventosEmpresaAT.xls` (18-dic 19:43, 3 registros) y `ReporteEventosEmpresaAT (16).xls` (19-dic 18:44, 49 registros). El sufijo "(16)" lo pone la app (`_rutaLibre`: si el nombre ya existe, le pone " (N)"), así que el "(12)" de la cola vieja es el mismo mecanismo con otro número; **la app lee el más reciente**, o sea `(16)`: si se borra ese, quedan 3 registros. (4) **Cootracom no tiene** la carpeta `3. Gestión de la Salud`: con esa empresa el 3.2.3 queda vacío con el aviso "sin carpeta 3.2.3" (no es un bug).

**Lo que decidió el owner.** *"No, déjalo así"*: la validación de la "Razón Social" contra la empresa activa **no se implementa**. Queda como laguna conocida y documentada, no como un descuido.

**Lo que NO se tocó.** El código: esta ronda **no tiene paquete**. Ni el módulo 3.2.3, ni el lector, ni el bridge de la ARL, ni `main.js`, ni la base de datos, ni la paleta, ni el contrato de 19 columnas. Solo los cuatro documentos (`PROMPT.md` con la trampa 496, `BITACORA.md`, `Historial.md` y `CONTEXT.md`).

**Batería global.** No se corrió: esta ronda no toca código. La última medida, de la 📦1244: **273 tests, 269 en verde, 4 con fallos — los 4 de siempre** (`test-cache-bust-anexos-1083.js` [0/0] y los tres falsos rojos del runner), más 4 tests SIN RESUMEN. **Cero regresiones.**

**El commit y el push.** Los documentos de esta ronda quedan **sin commitear** (§5.1): el commit es del owner ("dale" / "OK" / "commit" / "perfecto"); el **push** solo si lo dice ("pushea").

**Cola para la próxima jornada.** (1) **Probar en la app** (el pendiente de la 📦1240 sigue abierto): reiniciar la app → 3.2.3 → "Descargar Excel de la ARL"; debe bajar **un solo** archivo, la ventana del portal cerrarse **al final** y salir "Excel leido y tabla actualizada (N registros)" sin rojo. (2) Si se quiere limpiar `ARL Colmena` de Aseplus, el archivo a borrar es el **viejo** (`ReporteEventosEmpresaAT.xls`, 18-dic, 3 registros), **no** el `(16)` (49 registros). (3) En el Tablero: **poner el número real de trabajadores** con "Ajustar base" y ver cómo cambian el IFA, el IG y la proporción de accidentabilidad; y verificar el **tema oscuro** (las barras y las curvas tienen que cambiar de color con el fondo). (4) **Decisión pendiente del owner**: unificar los dos juegos de filtros (tabla y tablero) o dejarlos como están. (5) **Decidido y sin hacer**: la validación de la "Razón Social" del Excel contra la empresa activa (esta 📦1245); si algún día se pide, el criterio es "contiene" y no igualdad estricta, porque en la app la empresa se llama "Aseplus" y en el archivo es "ASEPLUS CARIBE SAS".

### 📦1246 · La descarga automática del Excel de la ARL: la app lo baja sola los lunes y los viernes

**Lo que pidió el owner.** *"QUIERO QUE SE HAGA LA AUTOMATIZACIÓN DE EJECUCIÓN DE DESCARGAR EXCEL DE LA ARL, QUIERO QUE LA APP LO HAGA CADA SEMANA TODOS LOS LUNES Y TODOS LOS VIERNES DE CADA SEMANA, DOS VECES POR SEMANA"* (19-dic-2026), en el 3.2.3. Sus tres decisiones: **9:00 AM**, **solo con la app abierta** (con la corrida atrasada al abrirla) y **todas las empresas que tengan carpeta 3.2.3**.

**Lo que encontró la medición (contra el código, no contra la impresión).** (1) **Todo el flujo de descarga ya vivía en el proceso principal** (`exportarReporte` → `_exportarReporteFlujo`): no depende del renderer, así que un reloj lo puede disparar. (2) **El reconectado automático ya existía**: si la sesión no está viva, el flujo entra solo con las credenciales cifradas de este equipo (el paso 1 de `_exportarReporteFlujo`) — la pieza que faltaba. (3) **Los límites reales**: la app se sale al cerrar todas las ventanas (`window-all-closed` → `app.quit()`), así que **no hay reloj con la app cerrada**; si la ARL pide captcha o segundo factor, la corrida **no puede seguir sola** (el bridge lo detecta y deja la ventana a la vista); y la ventana del portal saltaba a la vista en cada export, lo que en una corrida automática no sirve. (4) **Las credenciales son un solo juego por equipo** (`arl-credentials.enc`, cifrado con `safeStorage`): no hay un login por empresa.

**Lo que cambió.**

1. **`main/arl-programador.js` (nuevo)**: el reloj. **Duerme hasta la próxima corrida**: al arrancar calcula cuándo toca (día programado + hora) y se queda dormido hasta ese momento; al despertar mira si toca (día programado + hora pasada + no haber corrido hoy), corre y se vuelve a dormir. **No hay chequeo cada minuto**: entre una corrida y la otra la app no lee un archivo, no mira el reloj y no toca la red. La configuración vive en un archivo **chico y propio** (`arl-programacion.json`), NO en el `config.json` (que pesa 2,4 MB). Corre **una empresa por vez** (la ARL tiene una sola sesión y una sola ventana) y **la corrida atrasada se recupera al abrir la app** (es la misma regla, evaluada más tarde).
2. **El bridge**: ahora exporta `exportarReporte` y `prepararDescarga` (la corrida automática usa la **misma** descarga y la **misma** carpeta que el botón), acepta el **modo silencioso** (la ventana del portal se oculta) y **avisa si ya hay una descarga en curso** (`EXPORT_EN_CURSO`). Si la ARL pide captcha o segundo factor, la ventana **se muestra**: eso no lo puede resolver nadie más.
3. **`main.js`**: registra el reloj con la carpeta de la empresa (`config.companyPaths` → `3.2.3` → `ARL Colmena`) y avisa al renderer cuando termina una corrida.
4. **`preload.js`**: tres canales nuevos (`arl:programacion-estado`, `arl:programacion-guardar`, `arl:programacion-correr`).
5. **El 3.2.3**: un botón "**Automática**" en el encabezado que abre un **panel emergente** (cerrado por defecto): el interruptor, los días (L y V marcados), la hora (09:00) y cómo terminó la última corrida, con "Descargar ahora" para probarlo. El panel es **configuración**: el reloj es del main.
6. **El token de cache-bust** del módulo (`RES-20261219-v9-auto-arl`).

**Lo que NO se tocó.** El flujo de descarga que ya existía (se reusa, no se reescribe), la tabla del 3.2.3, el contrato de 19 columnas, el lector del Excel, la base de datos, la paleta, el modal de la ARL y el resto de la familia 📦1229-1240 (sus doce tests siguen en verde).

**Lo que cazó el test (y no los ojos).** (1) La normalización de la hora era **demasiado estricta**: un "7:5" (una configuración editada a mano) caía al valor por defecto en vez de normalizarse a "07:05". (2) La empresa **sin carpeta 3.2.3** (Cootracom, medido en la config real) se contaba como una **falla**: la corrida iba a decir "1 de 3 empresas" todos los lunes, cuando lo correcto es **saltarla** (el owner pidió "todas las que tengan 3.2.3"). (3) El primer falso del test le daba carpeta a Cootracom: el test estaba probando un caso que no existe.

**La corrida real (19-dic-2026, 19:55).** El reloj **disparó puntual**: el log dice `toca la descarga programada (sab 19:55)` a las **19:55:00.004**. Ingresó solo (con las credenciales cifradas de este equipo), eligió el contrato de Tempoactiva (1047184 TEMPOACTIVA EST SAS), midió y puso los filtros del reporte y dejó el Excel (`ReporteEventosEmpresaAT (2).xls`, 171.968 B) en la carpeta 3.2.3 de Tempoactiva. **Y después se colgó**: la segunda empresa (Temposum) no terminó, la corrida no terminó, y `ultimaCorrida` nunca se escribió.

**Lo que encontró la medición (el log, no la impresión).** (1) El export **cierra la ventana del portal al terminar** (`_cerrarVentanaPortal(600)`, "el export ya terminó y el Excel está en disco") y en una corrida automática **la empresa siguiente ya había tomado esa misma ventana** (la ARL tiene una sola sesión y una sola ventana). (2) Su `executeJavaScript` quedó esperando una ventana que se estaba destruyendo y **esa promesa nunca se resolvió**: el flujo no terminó nunca. (3) Las consecuencias fueron peores que el cuelgue: el cerrojo `EXPORT_EN_CURSO` ("ya hay una descarga en curso") quedó **puesto para siempre**, así que **ninguna corrida futura podía arrancar** — ni la del próximo lunes, ni el "Descargar ahora" del panel. (4) El archivo `arl-programacion.json` quedó sin `ultimaCorrida`: para el reloj, hoy seguía "sin correr".

**Lo que se corrigió (tres partes).** (1) **En una corrida automática la ventana del portal NO se cierra entre empresas**: se queda viva (con su sesión) y la reutiliza la siguiente; al terminar la corrida se cierra (`cerrarPortal`). (2) **El export tiene un reloj**: `exportarReporte` racinga el flujo contra un timeout de 6 minutos; al vencerse devuelve un error entendible, **libera el cerrojo** y la corrida sigue con la siguiente empresa. (3) **Cada empresa tiene su propio reloj en el programador** (9 minutos): la que no responde cuenta como FALLA y las demás siguen su camino.

**La lección.** Un recurso compartido no se suelta mientras otro lo está usando, y un `await` que puede esperar para siempre necesita un reloj: una promesa que nunca se resuelve no es un error, es una función que queda muerta sin decir nada.

**La segunda corrida (19-dic-2026, 20:12): el cuelgue ya no está, pero apareció algo PEOR.** Con el arreglo anterior la corrida **terminó** (escribió `ultimaCorrida`: 4 empresas, 1 con éxito) — pero **solo Tempoactiva descargó bien**: Temposum, Aseplus y Asel fallaron con "no se pudo elegir el contrato" y, aun así, **en sus carpetas quedó el reporte de Tempoactiva**.

**Lo que encontró la medición (la prueba, no la impresión).** (1) El log de la corrida de Temposum: la llamada a la API salió con `withNumWith=1047184` — el contrato de **Tempoactiva** — y el archivo se guardó en `2. Temposum Est SAS\...\ARL Colmena\`. (2) El **contenido de los archivos**: los `.xls` de Temposum, Aseplus y Asel **contienen el texto "TEMPOACTIVA"** (la columna "Razón Social" del reporte de la ARL) y los dos archivos legítimos de Aseplus contienen "ASEPLUS". (3) El tamaño: los contaminados pesan 171.968 B, exactamente lo que pesa el reporte de Tempoactiva (el de Aseplus pesa 131.008 B).

**La causa.** La ventana del portal **se reutilizaba** entre empresas, pero el portal, con esa ventana, **seguía en el contrato de la empresa anterior**: la empresa siguiente no encontraba la pantalla de contratos, no podía elegir el suyo y, aun así, el flujo **seguía adelante** — clic en "Buscar" sobre el reporte de la empresa anterior y el archivo caía en la carpeta de la empresa que venía. El flujo manual no lo notaba porque ahí hay una sola empresa por corrida.

**Lo que se corrigió (dos partes más).** (1) **En una corrida automática cada empresa arranca con una ventana NUEVA**: al terminar su export, la ventana del portal se cierra **ya** (no 600 ms después, que era lo que colgaba la corrida) y la siguiente empresa vuelve a la pantalla de contratos (la sesión vive en la partición, así que no hay que volver a escribir usuario y clave). (2) **El freno duro**: si el contrato de **esa** empresa no quedó elegido y medido, la corrida automática **se detiene** — no hay nadie para hacer clic a mano y, sin ese contrato, el portal seguiría mostrando el de la empresa anterior. En el botón de a mano el freno **no** se aplica: la ventana queda lista para que el owner haga clic en el Excel. (3) El programador hace una **pausa breve entre empresas**, para que la ventana que se cierra no se pise con la siguiente.

**La lección.** Reutilizar una ventana parece ahorrar tiempo, pero **el estado de la ventana es el estado de la empresa anterior**: lo que se comparte es el contexto, no solo el recurso. Y un flujo que no puede confirmar **a quién** pertenece el archivo **no debe descargar**: el freno va antes del "Buscar", no después.

**La tercera corrida (19-dic-2026, 20:31) y lo que pidió el owner.** El owner revisó lo que había quedado y dijo lo que había que asegurar: *"que la automatización también se asegure que está descargando la empresa con la que requiere y que los almacene en las empresas correspondientes sin cambiarlas de ruta"*.

**Lo que encontró la medición.** (1) **La contaminación ya no estaba**: la carpeta de Temposum quedó **vacía** y la de Aseplus conservó solo sus dos archivos con "ASEPLUS" dentro (los 7 archivos contaminados se borraron con el OK del owner; quedaron en la papelera). (2) **Pero la corrida se colgó en la segunda empresa**: la ventana nueva, que llega en blanco, **nadie le abrió el portal** —el flujo se quedó esperando una página que nunca llegaba, y el log quedó en silencio desde `arranca la descarga del Excel (empresa: Temposum)`.

**Lo que se corrigió (tres partes).** (1) **Una ventana nueva abre el portal**: si la ventana no tiene URL, se le carga el portal de la ARL (la sesión vive en la partición, así que entra sin usuario y clave). (2) **En una corrida automática el contrato es ESTRICTO**: la excepción "si hay un solo contrato en la lista, se toma ese" **queda solo para el botón de a mano**. Con la ventana reutilizada, el portal mostraba un único contrato —el de la empresa anterior— y la app lo tomaba **sin mirar el nombre**: por eso Temposum, Aseplus y Asel recibieron el reporte de Tempoactiva. (3) **El NIT es la prueba objetiva**: el portal muestra el Nit del contrato y la app tiene el Nit de la empresa (`config.companyPaths[key].nit`, medido en la config real: Tempoactiva 900511178, Temposum 900482839, Asel 901808617; Aseplus y Cootracom no lo tienen). Si los dos se conocen y **no coinciden**, **no se descarga** (`NIT_DISTINTO`).

**La lección.** Un nombre puede coincidir por accidente; **un NIT no miente**: la prueba de que el archivo es de la empresa no es el nombre de la carpeta, es el NIT del contrato del portal. Y una ventana que se crea nueva tiene que **abrir sola** lo que necesita: nadie le dice que cargue la página, y una página que nunca carga es una espera eterna.

**La cuarta corrida (19-dic-2026, 20:42): el freno duro funcionó, pero solo bajó la primera empresa.** El log: `Tempoactiva: OK — ReporteEventosEmpresaAT (17).xls`, y después `Temposum: FALLO — No se pudo elegir el contrato de Temposum en el portal: la corrida se detiene`, lo mismo para Aseplus y Asel, y `Cootracom: saltada`. **O sea: ya no quedó el archivo de nadie en la carpeta equivocada** (el freno cortó antes del "Buscar"), pero **tres empresas se quedaron sin descargar**.

**Lo que encontró la medición.** (1) Al abrir la ventana nueva, la SPA pidió `.../accidentes-de-trabajo-sin-legalizar/1.1.2.4?...&consecutiveContract=60307`: el **60307 es el contrato de Tempoactiva**. (2) El portal **recuerda el último contrato elegido**: con la sesión viva, la segunda empresa cae en el contexto de la primera y **no hay lista de contratos donde elegir el suyo**. (3) La lista de contratos solo aparece **después de entrar** (la primera empresa elige el suyo justo después del login). (4) Con el freno duro, el archivo de la empresa equivocada **no llegó a escribirse**: la carpeta de Temposum quedó vacía.

**Lo que se corrigió (la última pieza).** En una corrida **automática, cada empresa entra con su propia sesión**: se reinicia la sesión del portal (su partición propia: no se toca la base ni nada más de la app) y se entra con las credenciales guardadas de este equipo. Entrar de nuevo deja al portal en la **pantalla de contratos**, que es donde hay que estar. En el botón de a mano **no** se toca la sesión: ahí la persona decide.

**La lección.** Una sesión que recuerda el estado de la última empresa **no es una sesión de la empresa que toca**: es un contexto prestado. Y el lugar donde se eligen las cosas (la lista de contratos) **solo existe después de entrar**: si la siguiente empresa no entra, no tiene ni dónde elegir.

**La quinta corrida (19-dic-2026, 20:51): dos errores míos, los dos medidos.** El log: `no se pudo reiniciar la sesion del portal: sesion.cookies.clear is not a function` — **en Electron `cookies` no tiene `clear`** (tiene `get`, `set` y `remove`): la sesión NO se reiniciaba, que es justo lo que hacía falta, y por eso la segunda empresa seguía cayendo en el reporte de la primera. Y la excepción **"si hay un solo contrato, se toma ese"** seguía viva en el **botón de a mano**: era la misma puerta de la contaminación.

**Lo que se corrigió.** (1) La sesión se reinicia con la API que **existe**: `clearStorageData()` sobre la partición del portal (la de la ARL: ni la base ni nada más de la app se entera), con un respaldo que quita las cookies del portal una por una. (2) **La excepción "un solo contrato" se elimina**: la app **nunca** toma un contrato que no sea de la empresa, en ningún camino. (3) **El freno por falta de contrato ahora es de los dos caminos** y va **antes de tocar el portal**: a mano, la ventana queda lista para que el owner elija el contrato; en automático, la corrida se detiene.

**La lección.** (1) **Una API que no existe falla en silencio dentro de un `try`**: el log de un `WARN` es la única señal. (2) **Una excepción "de convenience" es una puerta**: la regla "si hay un solo contrato, ese es" parecía razonable y era exactamente lo que hacía que la empresa equivocada entrara. **Cuando una excepción salta el dato que debería verificar, se borra la excepción, no el dato.**

**Lo que pidió el owner después (y lo cambió).** *"La acción se ejecuta una vez el lunes a las 9 AM y una vez el viernes a las 9 AM"*: la primera versión **preguntaba cada minuto** si tocaba. El owner tenía razón: un chequeo por minuto **no ejecuta la acción más seguido, solo gasta**. Ahora el reloj **calcula la próxima corrida y duerme hasta ese momento** (`setTimeout`): entre una corrida y la otra la app no lee un archivo, no mira el reloj y no toca la red; al despertar corre lo que tocaba (de ahí sale la corrida atrasada) y se vuelve a dormir. Sin días marcados revisa cada 6 h (por si el owner los cambia desde la UI) y, cuando el owner guarda desde el panel, el reloj se rearma con la configuración nueva.

**Verificación.** El test propio nuevo `main/test-arl-programador-1246.js`: **63/63 checks + 2 mordidas** — la regla del calendario (la hora, los días, la marca del día, la corrida atrasada y la próxima corrida), el reloj que duerme (no hay `setInterval`, del lunes 9:00 al viernes 9:00 median 345.600.000 ms, sin días marcados revisa cada 6 h y al despertar corre la atrasada), la corrida con fakes (una empresa por vez, la que no tiene carpeta se salta, una que falla no tumba a las demás, la marca queda escrita y el reloj no corre dos veces), **la empresa que no responde (una empresa que se cuelga para siempre no impide que las demás se descarguen: su reloj la corta y la corrida sigue)** y el cableado (el bridge, el main, el preload y los ids del panel). Las **mordidas** muerden: si la marca del día no se respeta, el reloj corre dos veces; si el día de la semana se corre una posición, el lunes no se corre. Checks re-apuntados, nunca borrados: el contrato de ids del premium del 3.2.3 ahora incluye los ocho del panel nuevo (**26/26**), y los de la 📦1241 (**55/55**), la 📦1242 (**34/34**), la 📦1244 (**20/20**), la ARL 📦1230 (**60/60**) y la paginación (**23/23**) siguen en verde.

**Vistas previas.** `%TEMP%\ka-1246-auto-claro.html` y `%TEMP%\ka-1246-auto-oscuro.html` (el HTML y el JS reales del 3.2.3 con la API simulada): el panel se ve igual en claro y en oscuro, con L y V marcados, la hora y la última corrida.

**La sexta corrida (19-dic-2026, 21:16): 4 de 4 empresas, cada una en su carpeta y con su propio archivo.** El log: `Tempoactiva: OK`, `Temposum: OK`, `Aseplus: OK`, `Asel: OK` y `Cootracom: saltada (sin carpeta 3.2.3)`. Los contratos fueron los de cada empresa (1047184 TEMPOACTIVA, 97540 TEMPOSUM, 1074911 ASEPLUS CARIBE) y los archivos quedaron en la carpeta 3.2.3 de cada una, con **la marca de su empresa DENTRO** (TEMPOACTIVA, TEMPOSUM, ASEPLUS, ASEL: se busco el nombre y el NIT dentro del .xls, no se confio en el nombre del archivo).

**Lo que faltaba (medido en la corrida de las 21:01).** El error era `ERR_ABORTED (-3) loading 'https://portalcliente.colmenaseguros.com/portal-selection'`: el portal es una SPA y **despues de elegir el contrato sigue navegando**; cuando la app cargaba el reporte mientras eso pasaba, una de las dos navegaciones abortaba a la otra. Y en Aseplus y Asel ni siquiera aparecia la lista de contratos (el modulo que se clickeaba era "oficina digital radique novedades, actua").

**El arreglo (fix 6, tres partes).** (1) `_esperarPaginaQuieta`: antes de tocar el portal se espera a que la pagina termine de cargar. (2) `_abrirPantallaDeContratos`: si la lista de contratos no esta a la vista, se abre la pantalla de contratos (URL **medida** en el propio error del portal) y se reintenta la eleccion. (3) La carga del reporte **reintenta** si se aborta.

**La leccion.** Una SPA que sigue moviendose aborta la navegacion que le pides: `ERR_ABORTED -3` no es un error de la app, es el sintoma de dos navegaciones cruzadas. Y la URL de la pantalla que falta **se mide**: el propio error dijo cual era.

**La septima corrida (19-dic-2026, 21:28): funciono, pero dejo un archivo de mas por empresa.** El log: `descarga capturada: ReporteEventosEmpresaAT.xls` (21:28:28) y, cuatro segundos despues, `Excel descargado por la API: ...(25).xls` (21:28:41). El **portal baja el Excel solo al buscar** (la captura llega ~2 s despues del clic de "Buscar"), el boton de Excel no existe en esa pantalla, y el respaldo por la API **volvia a traer el mismo archivo**: dos archivos por empresa y por corrida (la carpeta de Tempoactiva llego a 23, y a 27 con las corridas de prueba).

**El arreglo (fix 7).** La linea de base de las descargas se toma **ANTES** del clic de "Buscar" (si se toma despues, la descarga ya esta contada y el guard nunca la ve: fue el error que cometi y se midio en vivo), y **si el archivo ya esta en disco, se usa ese**: la API solo se pide cuando no hay archivo. La corrida del 19-dic a las 21:31 lo confirmo: `el portal ya habia bajado el Excel: no se pide de nuevo`, **un solo archivo por empresa**.

**La leccion.** (1) **La linea de base se toma antes de la accion que dispara la descarga**: un guard que cuenta mal no protege nada (y la espera de 8 s no sirvio: el archivo se bajaba dos veces igual). (2) **Un respaldo no es un duplicado**: la API se pide solo cuando **no** hay archivo.

**La prueba que muerde.** Checks nuevos C27 (la SPA se calma antes de tocar el portal y el reporte reintenta si se aborta), C28 (si la lista de contratos no esta a la vista, se abre la pantalla y se reintenta) y C29 (el Excel no se baja dos veces: si el portal ya lo trajo, no se pide por la API), mas dos mordidas nuevas (D3b: si el guard del reuso desaparece, el test lo ve; D3d: si la linea de base se toma despues del clic, el test lo ve). En el test 1240 el escenario de export se midio **por evento** (no en un punto fijo del reloj: el flujo cambio y el check miraba antes de tiempo), **M1** se re-apunto a lo que la bandera protege (que la ventana no se cierre durante el export) y **M5** (nueva) deja ver que A2 no es un check vacio. Test propio: **70/70 + 4 mordidas**; la familia ARL (11 tests) en verde.

**Una nota del entorno (no es un defecto).** La app del owner corre bajo `npm run dev` (nodemon): **cada archivo que se toca reinicia Electron**. Por eso durante esta jornada la app se reinicio sola varias veces: eran los parches de codigo, no una falla. Con la app instalada (sin nodemon) eso no pasa.
**La limpieza (19-dic-2026, 21:5x).** Las corridas de prueba dejaron **44** copias del Excel (27 en Tempoactiva, 7 en Aseplus, 5 en Temposum, 5 en Asel: todas el mismo reporte). Con el OK del owner, **40 se movieron a la papelera** (recuperables) y **queda un solo Excel por empresa**: el de la corrida del 19-dic a las 21:31, con la marca de su empresa dentro (TEMPOACTIVA, TEMPOSUM, ASEPLUS, ASEL).
**Lo que falta probar en la app (no se puede simular).** (1) Que el ingreso automático con las credenciales guardadas funcione de verdad (si la ARL pide captcha o segundo factor, la corrida se detiene y hay que resolverlo a mano). (2) Que la descarga caiga en la carpeta 3.2.3 de cada empresa. (3) Que el reloj dispare solo: el lunes o el viernes a las 9:00 (o al abrir la app después de las 9:00 en uno de esos días).


**La trigésima tercera ronda (📦1248: el botón "Automática" con el progreso REAL) y la trigésima cuarta (📦1249: la hora con el aspecto de la app).** El botón "Automática" del 3.2.3 dejó de ser un simple interruptor: cuando la app baja el Excel de esa empresa, **el botón mismo se vuelve la pantalla de progreso** (cuatro fases: Sesión, Consulta, Descarga y Validación, con el porcentaje y el tiempo transcurrido), y hay un detalle flotante con los avisos reales de cada fase. Y el owner, mirando el panel, dijo que la selección de la hora *"se ve muy antiguo, no está alineado con los estilos modernos de la app"*: el culpable era el `<input type="time">` **nativo** (el control gris de Windows, con su relojito y su ventanita), contra el que **ningún token de la app puede hacer nada** porque es del sistema operativo y no del módulo.

**Lo que se hizo con la hora.** El input nativo **no se borró: se escondió** (`<input type="time" id="kAutoHora" value="09:00" class="kair-s323-hora-nativo" hidden>`) y **sigue siendo el valor de verdad**: lo que se ve es un **chip con reloj** (ícono, hora en cifras tabulares y una flechita) que abre una **rejilla emergente** con las **24 horas** y los **60 minutos**, en el mismo lenguaje visual de los chips de día. Al elegir, el chip escribe el "HH:MM" en el input escondido y **avisa con un `change`**: el resumen ("La app baja el Excel sola: lunes y viernes a las 09:00…"), el guardado y el reloj del proceso principal **no cambian ni una línea**. La rejilla **crece dentro de la tarjeta** (no es una ventana flotante: el panel tiene `overflow: hidden` y una flotante se recortaría), un clic afuera o el `Escape` la cierran, y el panel se adapta a la ventana (`max-height: min(660px, calc(100vh - 150px))`) con scroll propio si la ventana es baja. El tema oscuro tiene su azul propio: con `--k-primary` claro, el texto blanco de la opción activa no se leía.

**La lección.** **Un control del sistema operativo no se puede modernize con tokens: o se esconde, o se reemplaza.** Y cuando se reemplaza, **el valor de verdad no se mueve**: el input escondido quedó siendo el que guarda la hora, así que la lógica que ya existía (el resumen, el guardado, el `change`) siguió funcionando sin tocar una línea. Un componente nuevo **avisa como el viejo**: la mordida del test propio lo comprueba (si el chip deja de despachar el `change`, **lo que se guarda es la hora vieja**).

**La prueba.** Test propio nuevo `main/test-arl-hora-visual-1249.js`: **27/27 + 4 mordidas** (el contrato de ids, el input escondido, el CSS con tokens, el panel que se adapta a la ventana, y el **módulo real en jsdom**: el chip muestra la hora configurada, la rejilla se abre con 24 + 60 opciones, al elegir hora y minuto cambian el valor, el chip y el resumen, **lo que se guarda es la hora nueva**, un clic afuera y el `Escape` cierran, y los días siguen funcionando). La familia ARL entera en verde: progreso 📦1248 **62/62**, programador 📦1246 **70/70**, contrato 📦1233 **29/29**, json-cierre 📦1240 **27/27**, export 📦1231 **38/38**, recarga-excel 📦1238 **21/21**, solo-empresa 📦1247 **20/20**; el premium del 3.2.3 **26/26**; integridad **39 archivos OK**; barrido de caracteres prohibidos **0**; finales de línea **LF puro**.

**El token de cache-bust del módulo** se bumpeó a `RES-20261221-v12-reloj-hora-1249` (design_system §8: sin él, la app sirve el CSS viejo y el reloj no cambia en pantalla), y el check que lo medía (📦1248, C18) se **re-apuntó**, no se borró.

**La corrida que sí salió sola (21-dic-2026, 08:09-08:12).** El reloj de la app disparó la descarga del lunes y fueron **4 de 4**: Tempoactiva (08:10:05), Temposum (08:11:11), Aseplus (08:11:40) y Asel (08:12:08), **un archivo en la carpeta 3.2.3 de cada empresa** (medido en el disco, con la ruta completa de cada carpeta). El log lo dice: `toca la descarga programada (lun 05:58)` — la hora que estaba en la configuración en ese momento; ahora la configuración está en **09:00** (lunes y viernes) y el próximo disparo es el **viernes 21-dic a las 09:00**.



**La trigésima quinta ronda (📦1250: la hora, como el desplegable de "Registrar avance").** El owner, con la captura de "Registrar avance" (Selección y Contratación), pidió: *"podemos cambiar la forma de la selección de la hora como ya lo hacemos en registrar avance"*. La forma de la 📦1249 era correcta pero **distinta** de la que ya usa la app, y esa app **ya tenía el patrón**: un toggle tipo select con icono, valor y chevron que gira, que abre un **menú propio** con la rejilla de cuartos de hora en cuatro columnas, centrada en la hora elegida, sobre el `<input type="time">` nativo escondido que sigue siendo la fuente de verdad. En Selección son las clases `selg-dd*`; en el 3.2.3 son las mismas con el prefijo del módulo (`kair-s323-dd*`).

**Lo que costó (y fue la lección).** El menú **no cabía dentro de la tarjeta**: la tarjeta del panel se cerraba con `max-height` + `overflow: hidden` (la forma de la 📦1249) y **el propio desplegable se recortaba**. La tarjeta ahora se cierra con **`visibility`** (y no con `max-height`), así que el menú **flota sobre la página** como el de Selección. Y la hora es **obligatoria** acá (en "Registrar avance" es opcional y por eso tiene el botón "Sin hora"): la descarga siempre pasa a alguna hora, así que no hay botón de limpiar; la granularidad es la del patrón, **cuartos de hora** (00:00 a 23:45, 96 casillas).

**La prueba.** El test propio `main/test-arl-hora-visual-1249.js` (el mismo archivo de la 📦1249, con los checks **re-apuntados** al nuevo componente, ninguno borrado): **26/26 + 4 mordidas**. Los checks que hubo que re-apuntar (§7.3): el C8 del test de la 📦1246 ("el panel es EMERGENTE") ahora mira el cierre con `visibility` + `opacity`; el C18 del test de la 📦1248 y el A7/D4 del propio miran el token nuevo (`RES-20261221-v13-desplegable-hora-1250`). La familia ARL entera en verde (📦1246 **70/70**, 📦1233 **29/29**, 📦1240 **27/27**, 📦1231 **38/38**, 📦1238 **21/21**, 📦1247 **20/20**, 📦1248 **62/62**) y el premium del 3.2.3 **26/26**.

**La lección.** **Un patrón que ya existe en la app se COPIA, no se re-inventa**: la misma forma, los mismos nombres con el prefijo del módulo y las mismas reglas (el nativo escondido como fuente de verdad, el menú propio, el Escape y el click de afuera). Y **un componente que tiene que flotar sobre otra cosa no puede vivir dentro de algo que se recorta**: la restricción no era del menú, era de la tarjeta que lo contenía.



**La trigésima sexta ronda (📦1252: los accidentes sin radicar de la ARL, en el 3.2.1).** El owner, con las capturas del portal, pidió dos cosas: quitar la pestaña **"Conciliación"** del 3.2.1 (se había puesto ahí por error, cuando se estaba trabajando en el 3.2.3) y agregar un botón que consulte en la ARL los **accidentes de trabajo sin radicar**. La pestaña se quitó **entera** (el botón del nav, la sección, el estado, los listeners, el `dispatch`, las 7 funciones y las 25 clases `.furat-conc*`) y **el motor se conservó** (`main/furat-bridge.js` con `conciliarFurat`, el preload, los dos casos de la lógica y `utils/`): el lector del Excel de Colmena y el cruce por radicado son las piezas que va a usar este mismo plan. Los checks que afirmaban la vista se **invirtieron** (§7.3) y el del premium pasó de "3 tabs" a "2 tabs".

**Lo nuevo.** Un botón **"Sin radicar"** en el encabezado del 3.2.1 y una tarjeta en el Resumen ("Accidentes sin radicar en la ARL") con un botón "Consultar en la ARL" que abre un **panel emergente** (max-height 0 → N + opacidad) con el encabezado del reporte (contrato, razón social, identificación) y la tabla de los accidentes (Número, Fecha de ocurrencia, Identificación, Tipo de trabajador). El backend es un handler nuevo `arl:accidentes-sin-legalizar`: usa la **sesión viva** de la ARL (o entra con lo **guardado en este equipo**), abre la página **medida** `/empresas/accidentes-de-trabajo-sin-legalizar/1.1.2.4` y consulta la **API que usa esa misma página** (medida en sus bundles): `GET /portal/back/accidentality/unlegalized/` con `quoteType=0`, `initialDate` (1 de enero del año en curso) y `finalDate` (hoy), `typeWorkerSearchAccidentsUnreported=Ambos` (el "Todos" del portal), `typeSearchAccidentsUnfiled=Radicacion` (el radio "Radicación del accidente") y `consecutiveContract` (el contrato de la sesión). La respuesta trae cada accidente con su número, fecha, identificación y tipo de trabajador. El renderer no habla con el portal: el main consulta y el 3.2.1 pinta.

**La prueba.** Test propio nuevo `main/test-furat-sin-radicados-1252.js`: **40/40 + 8 mordidas** — el contrato de ids, el CSS con tokens y el panel emergente, el cable entero (preload → lógica → main), la URL y el **endpoint medidos**, los seis parámetros de la consulta, el token de la sesión y el contrato medido, y el **módulo real en jsdom** (el botón consulta, la tabla se pinta con lo que devuelve la ARL, sin accidentes se dice que no hay, si falla se muestra el motivo, el HTML de la ARL se escapa y **el error que llega como objeto se ve con su mensaje real, nunca "[object Object]"**). Mirado en pantalla en tema claro y oscuro.

**La lección.** **Quitar una vista no es borrar su motor**: primero se pregunta para qué sirve lo que queda. Y **una consulta a un portal no siempre se puede automatizar por el formulario**: esa página usa el calendario **nativo** del navegador (no está en el DOM) y su botón "Buscar" solo se habilita con una fecha válida — cuando el control no se puede tocar, se va por la **API que usa la página**, que es lo que ya hacía el 3.2.3 para bajar el Excel.


**La trigésima séptima ronda (📦1253: la empresa correcta y el panel de automatización del 3.2.1).** El owner, sobre la consulta de los accidentes sin radicar: *"me está mostrando la información de Tempoactiva, necesitamos que pueda identificar la empresa con la que estamos trabajando y seleccione la empresa correcta, esto ya lo resolvimos en registro y análisis estadísticos"*. Y en el mismo mensaje: *"necesitamos también tener opciones de configuraciones para la automatización porque tendrá automatización también como la referencia"*. La referencia es el **3.2.3** (Registro Estadístico): el mismo camino, ya resuelto, y el mismo panel de engranaje.

**Lo nuevo (1): que la consulta use la empresa con la que se está trabajando.** El 3.2.1 repetía la trampa que el 3.2.3 ya había resuelto: el portal **recuerda el último contrato elegido** y, sin elegirlo, la consulta sale con los datos de la empresa anterior. Lo que se midió en vivo (21-dic-2026): el contrato se elige **93 ms después del login**, en la pantalla que **queda a la vista** (la del login, `/auth?code=…`) — **navegar se pierde esa pantalla**, y por eso el 3.2.3 elige sin navegar (el 3.2.1 ahora hace lo mismo); el clic **a veces no lo agarra la SPA** (1 de 5 corridas: la sesión se quedó en Tempoactiva), así que el cambio se **confirma** mirando la petición del propio portal (`new-login-with-new-contract` o `identification=<NIT>`) y se **reintenta** hasta 3 veces; y al cambiar de contrato **se renueva la cookie "token"**, mientras que el token medido antes puede ser el de la sesión anterior → la ARL responde **401 "El contrato no coincide"**. Con eso, el puente elige el contrato **de la empresa pedida** (el `consecutiveContract` sale de la petición de la empresa, por su NIT), **reinicia la sesión y entra de nuevo** si la sesión viva trae el contrato de otra, y **no muestra los datos si no son de la empresa pedida** (`EMPRESA_DISTINTA`: el NIT contra el NIT, y el nombre normalizado cuando el NIT no está en la config). La consulta y la descarga del Excel no pueden pisarse (una sola sesión y una sola ventana de la ARL): `ARL_OCUPADA`.

**La prueba en vivo (e2e contra el portal).** Con el puente real y las credenciales cifradas del owner (en un **perfil de pruebas**, para no tocar el archivo de él): **Aseplus** → `ASEPLUS CARIBE SAS` (NIT 900829731, contrato 1074911) con **2 accidentes sin radicar** (`L6050660` 14/10/2026 `1049537545 CC` Dependiente y `L7101192` 19/12/2026 `1129537747 CC` Dependiente) en **14,9 s** — **ya no sale Tempoactiva**; y **Tempoactiva** (regresión) → `TEMPOACTIVA EST SAS` (NIT 900511178) con su accidente `L6034561` de 19/04/2026 en **12,8 s**, idéntico a la ronda anterior.

**Lo nuevo (2): el panel de automatización.** Un **engranaje** junto a "Consultar en la ARL" que abre un panel **emergente** (max-height 0 → N + opacidad) con los mismos controles de la referencia: prender la automatización, mostrar las ventanas del portal, los 7 días, la hora (chip con el menú de 96 casillas de cuartos de hora), el estado de la última corrida, "Consultar ahora" y "Guardar". Todo el panel se pinta con los **tokens** del módulo (el modo oscuro se recolorea solo).

**El reloj: el mismo, no una copia.** Es `main/arl-programador.js` (el del 3.2.3) con lo que cambia **inyectado**: su archivo propio `furat-programacion.json`, el valor por defecto **APAGADO** (la automatización la enciende el owner), la etiqueta de la corrida ("consulta") y `sinCarpeta: true` (no descarga archivos: consulta). La empresa con la que se consulta la **registra el 3.2.1 al abrirse** (`furat:programacion-empresa`): el reloj no adivina y, sin empresa, la corrida avisa `SIN_EMPRESA`. El resultado se guarda **por empresa** (`furat-sin-radicados.json`) para que el 3.2.1 muestre lo último ya consultado sin pegarle a la ARL otra vez. Los canales son **propios** (`furat:programacion-*`, `furat:sin-radicar-ultimo`): el 3.2.3 no se tocó (su archivo, su default y su mensaje siguen igual) y su test quedó en **70/70**.

**La prueba.** Test propio nuevo `main/test-furat-programacion-1253.js`: **49/49 + 10 mordidas** — el HTML y el CSS (panel emergente y solo con tokens), el cable entero (preload → lógica → main → visor), el puente (la empresa, la confirmación, la cookie, el NIT, `EMPRESA_DISTINTA`), el reloj (archivo propio, apagado, empresa registrada, canales propios) y **el módulo real en jsdom** (el engranaje abre el panel, los días y la hora se mueven, "Guardar" y "Consultar ahora" le hablan al main, y el 3.2.1 pide la última consulta guardada al abrirse). Las **mordidas** mutan el código real y cada una tiene que romper el check que lo vigila (incluida la que vuelve a navegar antes de elegir el contrato).

**La lección.** **La empresa con la que se trabaja no se deduce: se elige, se confirma y, si hace falta, se reinicia la sesión.** Y **un reloj puede servir a dos módulos si lo que cambia se inyecta**: no se copia el reloj, se le pasa su archivo, su default y su etiqueta.

**Estado de cierre de la jornada (22-dic-2026).** Las rondas **📦 1216-1256** están implementadas, verificadas y **commiteadas y pusheadas**: las diez primeras (📦 1216-1225) con el commit de código `ea7e7579`, el de documentación `637c6c73` y el de corrección de prosa `91e28e7b`, y la **décima** (📦1225: el tablero refleja el avance como la tabla) con el de código `356dd610` (14 archivos, +375 / −29) y el de documentación `cdfc944c` encima; la **undécima** (📦1226: al cerrar "Contratado" el proceso arranca en Contratación) con el de código `05b0f6cf` (17 archivos, +947 / −61) y el de documentación `a874d4c6` encima; la **duodécima** (📦1227: la información del proceso es la de Selección) con el de código `3c8e6c6c` (8 archivos, +603 / −20) y el de documentación `4ef9e08c` encima; la **treceava** (📦1228: la presentación de Contratación con el idioma de Selección) con el de código `bd96fa63` (6 archivos, +930 / −526); las **trece** rondas 📦1229-1240 (la integración con la ARL Colmena: bajar el Excel de accidentes al 3.2.3, leerlo y actualizar la tabla) con el commit de código `d4a601a3` (28 archivos) y el de documentación `42189992` encima; las **cuatro** 📦1241-1244 (el Tablero Estadístico que dice la verdad, las cards y las gráficas con el lenguaje de Gestión Humana, la demo que desaparece del 3.2.3 y el fixture de datos inventados en los tests) con el de código `c73755ef` (12 archivos, +2222 / −383) y el de documentación `cfe21794` encima; y las **tres** 📦1245-1247 (la validación de la empresa en el 3.2.3 y en la ARL —que dejó una laguna que el owner decidió no tapar: nadie contrasta la "Razón Social" del Excel—, la descarga programada del Excel los lunes y los viernes a las 9:00 con el reloj que duerme en el proceso principal, y el aviso que ahora dice de qué empresa es cada Excel) con el de código `40d062b7` y el de documentación `03e6c61b` encima; y la **treinta y quinta** (📦1251: el estado de cierre que dice la verdad, con los hashes medidos de la tanda 1248-1250 y la cola de la próxima jornada) con el de documentación `af7f113c` encima. `Dev` sigue intacto en `58c28bfb`; el remoto, **medido con `git ls-remote`**, deja `origin/Dev-Port` = `df987ccb` y `origin/Dev` = `58c28bfb`. La **trigésima tercera** (📦1248: el botón "Automática" del 3.2.3 se vuelve la pantalla del progreso REAL de la descarga de esa empresa, con sus cuatro fases —Sesión, Consulta, Descarga y Validación— y un detalle flotante con los avisos reales de cada fase), la **trigésima cuarta** (📦1249: la selección de la hora deja de ser el `<input type="time">` nativo —el control gris de Windows que el owner llamó "muy antiguo"— y pasa a un control de la app; el input queda escondido y **sigue siendo el valor de verdad**, así que el guardado, el resumen y el reloj no cambian ni una línea) y la **trigésima quinta** (📦1250: con la captura de "Registrar avance", la hora pasó a ser **el mismo desplegable de la app** —toggle tipo select y menú propio con la rejilla de cuartos de hora de 00:00 a 23:45—; y para que el menú salga de la tarjeta, la tarjeta se cierra con `visibility` y no con `max-height`) quedaron **commiteadas y pusheadas** (la de código `c7d72c05`, 14 archivos, +2 869 / −132, y la de documentación `75e2b751`, 4 archivos, +93 / −2, encima), ya verificadas (📦1248 **62/62**, 📦1249 y 📦1250 **26/26 + 4 mordidas**). La **trigésima sexta** (📦1252: la pestaña de Conciliación fuera del 3.2.1 y el botón que consulta en la ARL los accidentes de trabajo sin radicar) y la **trigésima séptima** (📦1253: la consulta con la empresa con la que se está trabajando y el panel de automatización del 3.2.1) quedan **commiteadas y pusheadas** (la de código `6d719ef0`, 16 archivos, +2 898 / -576, y la de documentación encima), ya verificadas (📦1252 **40/40 + 8 mordidas** y 📦1253 **49/49 + 10 mordidas**; la batería global, **279 tests**: 236 con resumen verificable en verde, 42 que salen con 0 sin imprimir resumen y **1 rojo** —el de siempre, el cache-bust de los anexos—, con **cero regresiones**), con la familia ARL entera en verde y el premium del 3.2.3 en **50/50**. **La corrida que salió sola (21-dic-2026, 08:09-08:12): 4 de 4 empresas, un archivo en la carpeta 3.2.3 de cada una** (Tempoactiva 08:10:05, Temposum 08:11:11, Aseplus 08:11:40, Asel 08:12:08, medido en el disco con la ruta completa de cada carpeta). El reloj quedó con el horario real: **lunes y viernes a las 09:00**. **Cero regresiones.**

**Lo que falta probar en la app.** (1) **Cerrar y volver a abrir la app** (el código cambia y las migraciones corren al abrir). (2) Gestión Humana → Contratación: la ficha del owner tiene que verse como la de Selección (avatar, cargo, "Paso 1/6", los seis puntos, los seis datos en chips y el "Paso actual"); al abrirla tiene que salir el expediente con la cabecera, el avance, los chips de contacto y la línea de tiempo con los 6 pasos; el paso 1 tiene que poder expandirse (fecha, notas, "Adjuntar" y "Marcar como completado") y el soporte se tiene que ver en la línea del paso (📦1228). (3) En la pestaña "Selección", todo tiene que verse IGUAL que antes (esa vista no se tocó) y el botón "Ver en Contratación" tiene que seguir ahí (📦1226). (4) Gestión Humana → Selección → abrir el expediente "Prueba" (C.C. 987654321): tiene que salir el aviso "Ver en Contratación" y el proceso "Prueba" tiene que estar en Contratación con la fecha 17/12/2026, el teléfono 3212165383 y el correo 321@live.com (📦1227). (5) En "Registrar avance" de la etapa "5 · Exámenes médicos", la zona del examen tiene que aparecer, "Leer el examen" tiene que leer el PDF y "Guardar" sin leer **no tiene que guardar**.

**Para reverificar sin la app.** La maqueta del puerto **8756** quedó corriendo con el CSS y el JS reales de las dos vistas y el **bridge real contra una COPIA de la base real**: el proceso del owner ("Prueba", C.C. 987654321) aparece en Contratación con sus datos y en Paso 1/6, y su detalle se abre como expediente. Para rehacerlo de cero hay que reiniciar el proceso (`%TEMP%\ka-1228-preview.js`), que copia la base real otra vez.

**Cola para la próxima jornada.** (1) **Ver el desplegable de la hora en la app**: 3.2.3 → "Descargar Excel de la ARL" → botón "Automática" → abrir el panel: la hora tiene que verse como el desplegable de "Registrar avance" (reloj, la hora en cifras y el chevron), el menú tiene que abrir con sus cuatro columnas de cuartos de hora (00:00 a 23:45) con la elegida resaltada, y elegir una tiene que cambiar el valor guardado, el resumen y el reloj del proceso principal (📦1250). (2) **El tema oscuro**: el menú tiene que salir con su azul y la hora elegida resaltada (📦1250). (3) **El progreso real**: cuando la app baje el Excel, el botón "Automática" tiene que mostrar sus cuatro fases (Sesión, Consulta, Descarga y Validación) y el detalle flotante con los avisos reales de cada una (📦1248). (4) **Cerrar y volver a abrir la app** (el código cambia y las migraciones corren al abrir). (5) La rama local `Dev` sigue vieja: no se tocó (`58c28bfb`). (6) Los 4 rojos de la batería siguen siendo los de antes (el cache-bust de los anexos y los tres "cards-v2" del runner). (7) La laguna conocida: nadie contrasta la "Razón Social" del Excel de la ARL (📦1245, trampa 496).


### 📦1256 · El 3.2.1 alineado con el 3.2.3: el panel, el avance real y la consulta sin ventanas

El botón de automatización del 3.2.1 ahora es el botón "Automática" del 3.2.3, con su desplegable flotante. El avance de la consulta es real (cuatro fases, porcentaje, tiempo y detalle por fase) y va por un canal propio, `furat:progreso`, para que la vista del 3.2.3 no pinte esta consulta como una descarga. La consulta de a mano respeta "Mostrar las ventanas del portal": el pedido llega completo al puente (antes la capa de lógica botaba `silencioso`, `mostrarVentana` y `origen`, y la ventana se abría igual). Y el HTTP 404 con "No se encontraron accidentes sin legalizar" ya no es un error: es el resultado vacío, que se pinta como la buena noticia; el aviso de error tiene su propia clase roja.

**Verificado en la app (22-dic-2026, Temposum):** "Consulta completada · 100% · 14s", "0 accidentes sin radicar", contrato 97540, NIT 900482839, y el recuadro verde de "La ARL no reporta accidentes de trabajo sin radicar."

**Commits.** El de código, `09e8383f` (15 archivos, +1 965 / -106). El de documentación, encima, cita ese hash. Con el push quedan publicados también el 📦1254-1255 (`543b8448`), que estaba sin pushear y sin documentar.


### 📦1254-1255 · La última descarga del 3.2.3 sobrevive al reinicio y el contrato de la ARL se elige antes de exportar

La última descarga o automatización del 3.2.3 se guarda por empresa en un archivo chico y propio (`arl-ultima-descarga.json`, al lado de `arl-programacion.json`, no en el `config.json` de 2,4 MB ni en el de la programación) y se restaura al abrir la app: el botón "Automática" muestra las cuatro fases, el mensaje y los avisos de cómo terminó ESA empresa (éxito o error real), y ya no se borra solo a los 6/10 s. `main/arl-ultima-descarga.js` normaliza y guarda: la vista guarda el resultado rico (`validado: true`, con fases, avisos, tiempos y origen); el reloj del main guarda el básico (`validado: false`) cuando una corrida automática termina con la vista cerrada, sin pisar el rico de la misma corrida ni a otra empresa. Canales `arl:ultima-descarga-leer` / `arl:ultima-descarga-guardar` (`preload.js`: `arlUltimaDescargaLeer` / `arlUltimaDescargaGuardar`), `main.js` registra `registrarUltimaDescargaArl` y le pasa `guardarResultadoEmpresa` al reloj. En el 3.2.3 se quitó `_programarOcultarProgreso`; `cargarUltimaDescarga` restaura al abrir si el botón está en reposo (la corrida en vivo manda) y un error restaurado dice "Error en la descarga" o "Error en <fase>" según la fase real.

En el puente ARL Colmena: `_reiniciarSesionPortal` cierra la ventana anterior y limpia `_tokenPortal`, `_cabecerasPortal` y `_apiReciente`; `_intentarIngreso` sube a 10 intentos con espera de 2,5 s; `CLIC_MODULO` no toca "Ingresar" si la página es el login de Azure B2C (`input[type="password"]`); `_abrirPantallaDeContratos` reintenta si la SPA aborta con `ERR_ABORTED`; `_esperarYSeleccionarContrato` espera hasta 12 s a que la SPA pinte la lista; `_contractIdDeLaEmpresa` solo mira las peticiones posteriores al marcador `desdeContrato` (por NIT, HTML `authContractId`, URLs/cuerpos y, por último, cookies de la sesión actual) y nunca el contrato de otra empresa; `_descargarPorApi` usa `_autorizacionDeLaPortal()` (cookie "token" actual con Bearer); `_exportarReporteFlujo` toma `desdeContrato` antes de elegir el contrato y espera la lista tras abrir la pantalla de contratos. Cache-bust: `renderer.js` a `RES-20261222-v14-ultima-descarga-1254`.

**Pruebas:** `main/test-arl-ultima-descarga-1254.js` **35/35** y `main/test-arl-colmena-descargar-ahora-1255.js` **32/32**; familia ARL/3.2.3 actualizada (1233, 1231, 1235, 1249, 1248).

**Commits.** El de código, `543b8448` (15 archivos, +2 119 / −48).

### 📦1257 · La última consulta del 3.2.1 sobrevive al reinicio y la consulta manual va por el reloj

La última consulta de accidentes sin radicar del 3.2.1 (éxito o error) se guarda RICA desde la vista y se restaura al reabrir: la tabla si salió bien o el error real si falló, sin mostrar una tabla vieja como si la última consulta hubiera sido buena. "Consultar en la ARL" ahora pasa por `furat-programacion-correr` con `{ empresa }`, igual que la consulta automática: respeta "Mostrar las ventanas del portal", guarda la tabla y el estado rico, y emite el avance. El origen real (`manual` / `automatico`) viaja desde `main/arl-programador.js` y `main/furat-programador.js` hasta el puente. El panel usa estado local como el del 3.2.3: "Guardar" no pisa la última corrida con "Guardado." (avisa en `#autoSinRadicarAviso`, `aria-live="polite"`, clase `.furat-auto__aviso`) y "Consultar ahora" guarda la configuración visible antes de correr. Y el contrato tras abrir `/portal-selection` se espera con `_esperarYSeleccionarContrato` (como el 3.2.3): elegir en el mismo instante daba "no se ve la lista de contratos" y un `SIN_CONTRATO` falso (Aseplus, 23-dic-2026 09:50); el mensaje de error ahora dice el motivo real y con puntuación. Cache-bust a `FURAT-20261223-v15-sin-radicados-1256` en los cuatro puntos.

**Verificado en la app (23-dic-2026, Aseplus):** consulta completada, **100% en 15 s**, **1 accidente sin radicar** (contrato 1074911, ASEPLUS CARIBE SAS, NIT 900829731, fila 19/12/2026 `L7I0I192` `1129537747 CC` Dependiente).

**Pruebas:** 1256 **53/53**, 1253 **58/58**, 1252 **40/40**, 1255 **34/34** (+12 mordidas), 1229 **42/42**, 1230 **60/60**, 1246 **70/70**, 1248 **62/62**, 1254 **35/35**, conciliación **66/66**, 1233 **29/29** y 1247 **20/20**.

**Commits.** El de código, `b4f231f1` (14 archivos, +844 / −137). El de documentación, encima, cita ese hash y el de `543b8448`.

**Estado de cierre de la jornada (23-dic-2026).** Rondas **📦1254-1255** y **📦1257** implementadas, verificadas, commiteadas y pusheadas: código `543b8448` (15 archivos, +2 119 / −48) y `b4f231f1` (14 archivos, +844 / −137), con el commit de documentación encima. `origin/Dev` sigue en `58c28bfb`; la rama local `Dev` sigue intacta.

**Cola para la próxima jornada.** (1) **El tema oscuro** del panel flotante y del aviso de error. (2) **Probar en la app** la última descarga del 3.2.3 y la última consulta del 3.2.1 tras cerrar y reabrir la app; que "Consultar en la ARL" respete el interruptor de ventanas, guarde tabla y estado, y emita el avance; que "Guardar" no borre la última corrida y "Consultar ahora" guarde la configuración visible; y que Aseplus elija su contrato sin `SIN_CONTRATO` falso. (3) **Cerrar y volver a abrir la app** después de cada tanda. (4) La rama local `Dev` sigue vieja: no se tocó (`58c28bfb`). (5) Los 4 rojos de la batería siguen siendo los de antes (el cache-bust de los anexos y los tres "cards-v2" del runner). (6) La laguna conocida: nadie contrasta la "Razón Social" del Excel de la ARL (📦1245, trampa 496).


### 📦1258 · Las cards del 3.2.1 y del panel de control leen la consulta de la ARL

Las cards de "Accidentes del año" y "del mes" del 3.2.1 ya no salen de la metadata de los FURAT radicados: salen de la **última consulta a la ARL** (los accidentes sin radicar), que es la que se guarda por empresa en `furat-sin-radicados.json`. El visor suma `furatFechaArl()` (parsea y valida la `dd/mm/yyyy` de la ARL) y `furatResumenArl()` (los del año en curso, los del mes en curso y la serie de 12 meses). La card del mes **solo se muestra si el evento es del mes en curso**: si no hay, queda VACÍA (sin valor, sin chip, sin bajada y sin curva, con `.furat-kair-kpi--vacia`). Sin consulta, o con la última corrida fallida, el año muestra un guion y el motivo ("Sin consultar" / "La última consulta falló"): **no se inventa un 0**.

El Panel de Control sigue la misma fuente: `leerUltimaConsultaFurat(companyName)` lee el mismo archivo (por empresa, con el mismo fallback de mayúsculas), el bloque 2.6 de `getDashboardAlertas` arma `accidents_year`, `accidents_monthly` y `accidents_month` desde los ítems de la ARL (con `accidents_fuente: 'arl-3.2.1'`), sin consulta quedan en `null` (`accidents_fuente: 'sin-consulta'`) y el Excel del 3.2.3 ya no pisa el dato. La card "Accidentes (año)" del panel muestra un guion sin consulta, el chip "N este mes" solo aparece si hay eventos del mes, la bajada dice "Accidentes sin radicar que reporta la ARL." y el pie lleva al 3.2.1. El hero ya no dice "0 accidentes" sin consultar.

**Pruebas:** `main/test-furat-cards-arl-1258.js` **43 checks + 12 mordidas** (el visor en jsdom, `leerUltimaConsultaFurat` ejecutado y el panel renderizado en un `vm`); los checks de 📦1169 y 📦1171 que codificaban el dato anterior se **re-apuntaron** al dato nuevo, no se borraron (1169 **39/39**, 1171 **39/39**); batería de la familia **23 de 23 en verde**.

**Commits.** El de código, `2bb39a22` (13 archivos, +819 / −62).

**Estado de cierre de la jornada (23-dic-2026).** Rondas **📦1254-1255**, **📦1257** y **📦1258** implementadas, verificadas y commiteadas: código `543b8448` (15 archivos, +2 119 / −48), `b4f231f1` (14 archivos, +844 / −137) y `2bb39a22` (13 archivos, +819 / −62), con el commit de documentación encima. `origin/Dev-Port` queda en el commit de documentación; `origin/Dev` sigue en `58c28bfb` y la rama local `Dev` sigue intacta.

**Cola para la próxima jornada (📦1258).** (1) **Probar en la app** las cards del 3.2.1 y las del panel con la última consulta de Aseplus (1 accidente sin radicar del 19/12/2026): el año y el mes tienen que mostrar 1, el pie del panel tiene que llevar al 3.2.1 y una empresa sin consulta tiene que mostrar el guion con "Sin consultar". (2) **El tema oscuro** de la card vacía (sigue pendiente de la cola de 📦1256). (3) **Cerrar y volver a abrir la app** después de cada tanda (el código cambia y las migraciones corren al abrir): las cards tienen que seguir mostrando la última consulta, porque vienen del archivo y no de la sesión. (4) La rama local `Dev` sigue vieja: no se tocó (`58c28bfb`). (5) La batería COMPLETA (los 283 archivos `test-*.js` de `main/`) no se corrió en esta tanda: solo la familia del 3.2.1, el Panel y el reloj del 3.2.3 (23 tests, todos en verde). (6) La laguna conocida: nadie contrasta la "Razón Social" del Excel de la ARL (📦1245, trampa 496).


### 📦1259 · La sincronización automática del 1.1 Inducción y Reinducción

El botón "Sincronizar" del 1.1 (Recursos) tiene la misma automatización estructurada del 3.2.3 y del 3.2.1: **un clic sigue sincronizando** y al lado está el **engranaje** con la configuración (el interruptor "Que la app sincronice sola", "Mostrar Excel durante la sincronización", los 7 días, la hora con 96 casillas, el estado de la última sincronización y "Sincronizar ahora"/"Guardar"). El botón muestra la **próxima corrida** y, mientras corre, el **avance real de 4 fases**: Archivo, Power Query, Lectura y Datos.

La automática corre **solo para la empresa con la que se está trabajando** (el módulo la registra al abrirse) y usa el **mismo reloj del 3.2.3** (`main/arl-programador.js`) con lo propio inyectado: su archivo (`inducciones-programacion.json`), sus canales (`inducciones:*`), **arranca apagada** y nombra al módulo ("las inducciones", no "la ARL"). La sincronización es la **misma** que usa el botón: `main/inducciones-sync.js` (buscar carpeta → buscar el Excel → refrescar Power Query por COM → leer con `xlsx` → invalidar la cache), con un candado propio y **sin handler propio**: el botón manual pasa por `inducciones:programacion-correr`, así el resultado queda guardado por empresa con su origen (`inducciones-ultima-sync.json`, rico/básico como en el 3.2.3). Dos defectos de fondo se arreglaron: **un timeout del refresh ahora es un error** (antes decía "Sincronización Completa" sin que Power Query bajara) y **el banner de "registros nuevos" compara contra el hash de la última sincronización** (antes comparaba contra `null` y nunca aparecía).

**Pruebas:** `main/test-inducciones-programacion-1259.js` **62 checks + 14 mordidas** (el reloj, la sincronización y el almacén **ejecutados** de verdad, y el módulo montado en **jsdom**); los checks del token de los 4 tests viejos se **re-apuntaron** (premium-v2 **87/87**, pickers **170/170**, modal-1093 **70/70**, cards-v2 **38/38**); batería de la familia **33 de 33 en verde**; barrido del repo con **0 problemas** y **0 caracteres prohibidos**.

**Commits.** El de código: `6b768de0`.
**La corrección de fondo (23-dic-2026).** El refresh ya no espera con un flag: la conexión Mashup del libro se pone **sincrónica** (`BackgroundQuery = False`) y `Connection.Refresh` la baja en bloque (**medido: 7,6 s**) trayendo el **error real** de Excel si falla (`1004 - [DataSource.Error] ...`). Cada salida del VBS es `ERROR|<código>|<detalle>` y el main las traduce a un mensaje para el owner; el techo de 5 min es ahora el **watchdog** del proceso principal, que mata el cscript y **solo** el Excel de la corrida (el Excel del usuario no se toca). El archivo **se guarda** (antes nunca se guardaba). La consulta del 1.1 es un **Sheet público** (no hay credenciales ni avisos que atender).
**Verificado en la app real:** el botón "Sincronizar" del 1.1 baja el dato, lo guarda y sale en **19 s** con "Sincronización completada" (antes fallaba siempre con un timeout inventado).
**La corrección (en la app real).** El techo del refresh de Power Query **subió a 5 minutos** (`TIMEOUT_REFRESH_SEGUNDOS = 300`): en la app real los 60 s se quedaban cortos (la descarga de Forms seguía bajando en el minuto 70). El VBS ahora **espera a que el refresh arranque** antes de preguntar por su estado (`WScript.Sleep 1500`), y el error dice **qué revisar** (probar "Mostrar Excel durante la sincronización"; puede ser una descarga lenta o credenciales del Power Query vencidas). El `.vbs` se **verifica compilándolo** con `cscript.exe`: una coma de más lo rompía y solo se veía cuando corría.

**Después de la corrección:** el test propio pasó a **65 checks + 15 mordidas** (el techo de 5 min, el error que dice qué revisar y el VBS compilado con `cscript.exe`); los 4 tests re-apuntados siguen en verde y la batería de la familia se re-corrió: **34 de 34**.

**Cola para la próxima jornada (📦1259).** (1) **Probar en la app**: "Sincronizar ahora" desde el panel, "Guardar" con días y hora, la corrida automática, la app cerrada a la hora (que se recupere al abrir), el avance visible en el botón y el error real si no hay Excel o el libro está abierto. (2) **El quinto lector**: las cards del Dashboard y del Panel leen el Excel por `calculateInduccionesStats` (`main.js:16742`), por fuera del módulo: si la sincronización falla, esas cards siguen mostrando el número viejo (queda anotado como riesgo 9 del plan, fuera de esta ronda). (3) **El tema oscuro** del panel flotante (sigue pendiente de la cola de 📦1256). (4) La rama local `Dev` sigue vieja: no se tocó (`58c28bfb`). (5) La batería COMPLETA (los ~283 archivos `test-*.js` de `main/`) no se corrió en esta tanda: solo la familia (33 tests, todos en verde).

### 📦1260 · El pulido visual del botón de sincronización del 1.1 y la topbar en orden


El botón del 1.1 ya funciona de verdad (la sincronización real, 19 s) y además se ve bien: el **resultado se muestra en una línea** ("Sincronizado" + el tiempo), **sin barra y sin chip de %** cuando terminó (el botón no pesa más que cualquier otro de la topbar), el **mensaje lleva el dato** ("334 registros actualizados") y no repite el título, la **barra se separa del texto** (nodos centrados en la pista) y **lo que no cabe se lee al pasar el mouse** (`title` con el texto completo). El **banner de "registros nuevos" se oculta** cuando la sincronización terminó bien: ya no ofrece sincronizar lo que ya está sincronizado. El historial de las 4 fases sigue en el detalle flotante.

**La topbar.** El chip de "Tempoactiva" **se fue** (estaba fijo en el HTML y mentía: el owner trabaja con Aseplus), el **engranaje quedó dentro del botón de sincronizar** (ya no es un hermano por fuera; un clic en él abre la configuración y NO sincroniza) y los tres botones quedaron en el orden pedido: **automatización → exportar → volver**.

**Pruebas:** `main/test-inducciones-programacion-1259.js` **73 checks + 23 mordidas**; los checks del token de los 4 tests viejos **re-apuntados** al token `INDUCCIONES-20261223-v27-topbar`; batería de la familia **34 de 34 en verde**; barrido del repo con **0 problemas** y **0 caracteres prohibidos**.

**Cola para la próxima jornada (📦1260).** (1) **Mirarlo en la app**: reiniciar la app y entrar al 1.1 (Talento Humano → Inducción y Reinducción). La topbar tiene que verse **sin el chip de "Tempoactiva"**, con el **engranaje dentro** del botón "Sincronizar" y los tres botones en el orden **automatización → exportar → volver**. Un clic en el engranaje abre la configuración **sin** sincronizar; un clic en el resto del botón sincroniza como siempre. (2) **El botón** queda para cuando el owner reinicie la app: el resultado tiene que verse en **una línea** ("Sincronizado" + el tiempo), sin barra ni chip de %, y el banner de "registros nuevos" tiene que quedar oculto después de sincronizar. (3) La **batería COMPLETA** (los ~283 archivos `test-*.js` de `main/`) sigue sin correrse: solo la familia (33 tests, todos en verde). (4) El **quinto lector** (las cards del Dashboard y del Panel leen el Excel por `calculateInduccionesStats`, por fuera del módulo) sigue pendiente de otra ronda: si la sincronización falla, esas cards muestran el número viejo. (5) El **tema oscuro** del panel flotante (pendiente desde 📦1256). (6) La rama local `Dev` sigue vieja: no se tocó (`58c28bfb`). (7) La laguna conocida: nadie contrasta la "Razón Social" del Excel de la ARL (📦1245, trampa 496).
