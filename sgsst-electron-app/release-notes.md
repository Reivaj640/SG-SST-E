# K+AIR v0.1.254

> Esto es para el **usuario final**. Para trabajar sobre la aplicación, ver
> [`PROMPT.md`](../PROMPT.md) y [`Historial.md`](../Historial.md).

## El menú ahora tiene dos niveles

El menú de la izquierda muestra primero las **secciones** y, dentro de cada una, sus
**módulos**. Antes todo venía en una sola lista.

## Las tarjetas de indicadores ahora están dentro de una card

En diecisiete módulos —recursos, inducciones, presupuesto, panel, capacitaciones, objetivos,
gestión integral, evaluación inicial, verificación, plan de trabajo, archivo y retención,
evaluación de proveedores, evaluación de selección, gestión del cambio, gestión de salud,
evaluaciones médicas y gestión humana— las tarjetas de indicadores dejaron de ser una tira
suelta y quedaron dentro de una card, como las del Inicio.

## Los filtros y las fechas se ven igual en toda la app

Los filtros y los campos de fecha de **ausentismo**, **COPASST**, **Comité de Convivencia**,
**capacitaciones**, **inducciones** y **Selección** ya no usan la lista gris del navegador ni el
calendario del navegador: usan los desplegables y el calendario propios de K+AIR, con el mismo
estilo en todos los módulos. Los datos no cambian; cambia cómo se eligen.

## Gestión Humana ahora son dos módulos

Lo que antes era un solo módulo se dividió en **Selección** y **Contratación**. En Selección
están los filtros de periodo, cargo y estado, el seguimiento de procesos según **ST-09**, la
pestaña de documentos de contratación y la **baja lógica con motivo** (el formulario ya no se
cierra solo). Las pantallas del módulo muestran sus tarjetas con la curva de 12 meses.

## El 3.3.6 de ausentismo lee de la base

Las vistas del 3.3.6 piden los registros a la base de datos y solo caen al Excel cuando la
empresa no tiene registros en ella. El histórico duplicado se deduplica al importar y
**Editar** escribe en la base. Además, al buscar una cédula la app la busca también en las
demás empresas y dice en cuál está la persona.

## La pantalla de empresas

La pantalla de empresas muestra la tarjeta de la última sesión y una grilla de chips para
encontrar la empresa de un vistazo.

## Correcciones

- El expediente del trabajador y sus modales ya no quedan por debajo del header ni descentrados.
- El velo del modal de inducciones ya no deja desplazar el fondo.
- El export de presupuesto avisa dónde quedó el archivo y sale con el formato oficial GI-FO-043.
- El selector de presupuesto ya no agarra el archivo genérico cuando hay dos por año.
- La columna INGRESO ya no muestra 0 tras importar el Excel legacy.
- El botón Eliminar ya no deja la configuración local de una empresa que el servidor ya no tiene.
- La pestaña de firma electrónica ya no muestra personas de prueba.

## Si usabas la app instalada

Actualiza con el instalador (`K-AIR-Setup-0.1.254.exe`): la anterior es del 17 de noviembre y
no trae nada de esta versión.

Al actualizar te va a **volver a pedir la autorización de datos**. Es un defecto conocido: la
pantalla de consentimiento se vuelve a mostrar cada vez que cambia el número de versión,
aunque el texto legal no haya cambiado.
