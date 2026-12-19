/* ==========================================================
   K+AIR Sección 3.2.3 — Registro y Análisis Estadístico
   JavaScript Logic
   ========================================================== */

(function kairSection323() {
  'use strict';

  /* ==========================================================
     SAMPLE DATA — 77 registros de referencia
     [anio, fecha, mes, ciudad, evento, nombreCompleto, sexo,
     identificacion, cargo, tipoEvento, severidad, estado,
     mortal, parteAfectada, mecanismo, lugar, agente, tipoLesion, descripcion]
     ========================================================== */
  const SAMPLE_DATA = [
    [2016,'2016-02-23','febrero','Puerto colombia','At','Amanda Molina Molina','CC 22510033','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Cabeza','Caida de objetos','Otras áreas comunes','Herramientas, implementos o utensilios','Golpe o contusion o aplastamiento','LA EMPLEADA SE ENCONTRABA LIMPIANDO UN TECHO CON UNA ESCOBA',''],
    [2016,'2016-03-22','marzo','Barranquilla','At','Monica Cardenas Pedroza','CC 1046812955','Auxiliar','Propios del trabajo','Muy leve','Cerrado','NO','Cabeza','Caida de objetos','Almacenes o depositos','Herramientas, implementos o utensilios','Golpe o contusion o aplastamiento','La trabajadora se encontraba en el bar sacando hielo de la nevera',''],
    [2016,'2016-03-26','marzo','Barranquilla','At','Zanith Suarez Perez','CC 22583181','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Pies','Caida de objetos','Otras áreas comunes','Ambiente de trabajo (incluye superficies','Herida','La trabajadora se encontraba realizando el aseo y tropieza',''],
    [2016,'2016-04-15','abril','Barranquilla','At','Alexis Vega Abello','CC 72231147','Ayudante de cocina','Deportivo','Alta inmediata','Cerrado','NO','Manos','Pisadas,choques o golpes .','Areas recreativas o deportivas','Ambiente de trabajo (incluye superficies','Golpe o contusion o aplastamiento','El trabajador participaba en campeonato de futbol interno',''],
    [2016,'2016-05-09','mayo','Barranquilla','At','Paola Maldonado Coronell','CC 1044390535','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Miembros superiores','Sobreesfuerzo, esfuerzo excesivo o falso','Oficinas','Ambiente de trabajo (incluye superficies','Torcedura, esguince, desgarro muscular,','Rodando archivador sintio dolor en hombro izquierdo',''],
    [2016,'2016-05-28','mayo','Barranquilla','At','Yurany Ospino Castillo','CC 1043604639','Cocinero','Propios del trabajo','Muy leve','Cerrado','NO','Pies','Pisadas,choques o golpes .','Escaleras','Ambiente de trabajo (incluye superficies','Luxacion','Bajando escaleras pisa mal y se cae golpeandose el pie izquierdo',''],
    [2016,'2016-06-21','junio','Barranquilla','At','Jose De la cruz Morante','CC 1088333361','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Ojo','Otro','Oficinas','Ambiente de trabajo (incluye superficies','Herida','Limpiando ventanas con destornillador se resbala y se causa herida',''],
    [2016,'2016-07-04','julio','Barranquilla','At','Erica Cervantes Buendia','CC 22584921','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Miembros superiores','Caida de objetos','Otras áreas comunes','Aparatos','Herida','Lavando utensilios se ocasiona herida con cuchillo',''],
    [2016,'2016-07-15','julio','Barranquilla','At','Francisco Barrios Cabrera','CC 72282718','Aux de bodega','Deportivo','Alta inmediata','Cerrado','NO','Miembros inferiores','Pisadas,choques o golpes .','Otras áreas comunes','Ambiente de trabajo (incluye superficies','Golpe o contusion o aplastamiento','Jugando futbol interno companero le golpea rodilla derecha',''],
    [2016,'2016-08-03','agosto','Barranquilla','At','Yesid Fierro Gomez','CC 8774378','Empacador','Propios del trabajo','Leve','Cerrado','NO','Miembros superiores','Caida de objetos','Areas recreativas o deportivas','Herramientas, implementos o utensilios','Luxacion','Bajando turbina de 15kg se resbala siente dolor en hombro',''],
    [2016,'2016-09-26','septiembre','Barranquilla','At','Yusef Amaya Molina','CC 1044391162','Ayudante de mantenimiento','Deportivo','Alta inmediata','Cerrado','NO','Miembros inferiores','Pisadas,choques o golpes .','Areas recreativas o deportivas','Ambiente de trabajo (incluye superficies','Golpe o contusion o aplastamiento','Jugando futbol companero le pega en rodilla izquierda',''],
    [2016,'2016-10-05','octubre','Barranquilla','At','Francisco Barrios Cabrera','CC 72282718','Aux de bodega','Propios del trabajo','Alta inmediata','Cerrado','NO','Miembros inferiores','Caida de objetos','Almacenes o depositos','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Recibiendo mercancia liston se parte le caen tubos en rodilla',''],
    [2016,'2016-10-30','octubre','Barranquilla','At','Luz Nova Hernandez','CC 44191674','Auxiliar','Propios del trabajo','Alta inmediata','Cerrado','NO','Pies','Pisadas,choques o golpes .','Escaleras','Ambiente de trabajo (incluye superficies','Torcedura, esguince, desgarro muscular,','Bajando escaleras se resbala se dobla pie izquierdo',''],
    [2016,'2016-12-13','diciembre','Barranquilla','At','Maryeli Herrera Andrade','CC 1048209377','Ayudante de cocina','Propios del trabajo','Muy leve','Cerrado','NO','Ojo','Exposicion ocontacto con sustancias noci','Otro','Herramientas, implementos o utensilios','Quemadura','Limpiando plancha caliente pisca de aceite cae en ojo',''],
    [2016,'2016-12-15','diciembre','Barranquilla','At','Emilton Rua Ospino','CC 72124042','Auxiliar','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Otro','Otro','Herramientas, implementos o utensilios','Herida','Porcionando lomos cuchillo se resbala se corta dedo',''],
    [2016,'2016-12-17','diciembre','Barranquilla','At','Jair rafael De la hoz Ahumada','CC 72210550','Auxiliar de cocina','Propios del trabajo','Severo','Cerrado','NO','Manos','Otro','Almacenes o depositos','Ambiente de trabajo (incluye superficies','Herida','Manipulando maquina tajadora se resbala cuchilla lesiona dedo 5',''],
    [2016,'2016-12-19','diciembre','Barranquilla','At','Yefri Romero Vasquez','CC 1043667569','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Miembros inferiores','Caida de objetos','Otro','Aparatos','Golpe o contusion o aplastamiento','Lavando caldero de 15kg se resbala golpea rodilla',''],
    [2017,'2017-05-12','mayo','Barranquilla','At','Jamircen Chala Villanueva','CC 1140831251','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Miembros inferiores','Caida de personas','Otras áreas comunes','Ambiente de trabajo (incluye superficies','Golpe o contusion o aplastamiento','Sirviendo pedido se resbala traumatismo rodilla izquierda',''],
    [2017,'2017-06-02','junio','Barranquilla','At','Yefri Romero Vasquez','CC 1043667569','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Exposicion o contacto con temperatura ex','Otro','Herramientas, implementos o utensilios','Quemadura','Lavando utensilios cogio olla caliente sin aviso',''],
    [2017,'2017-07-05','julio','Barranquilla','At','Ivan Perez Portillo','CC 8767528','Cocinero','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Exposicion o contacto con temperatura ex','Otras áreas comunes','Otros agentes no clasificados','Herida','Prendiendo horno con escape de gas sale llama',''],
    [2017,'2017-07-07','julio','Barranquilla','At','Duvan Arteta Molina','CC 1043932130','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Pies','Caida de objetos','Otras áreas comunes','Herramientas, implementos o utensilios','Herida','Limpiando con machete se enreda en rama se corta pierna',''],
    [2017,'2017-08-02','agosto','Barranquilla','At','Zamit Solano Mejia','CC 1048205563','Auxiliar de primeros auxilios','Deportivo','Leve','Cerrado','NO','Miembros inferiores','Pisadas,choques o golpes .','Areas recreativas o deportivas','Ambiente de trabajo (incluye superficies','Torcedura, esguince, desgarro muscular,','Jugando futbol pisa mal cae lesionando rodilla izquierda',''],
    [2017,'2017-08-03','agosto','Barranquilla','At','Alex Carpintero Ahumanda','CC 8487831','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Manos','Pisadas,choques o golpes .','Otras áreas comunes','Herramientas, implementos o utensilios','Herida','Cortando matas con machete se resbala herida dedo',''],
    [2017,'2017-10-27','octubre','Barranquilla','At','Jhonny Arrieta Llanos','CC 8699499','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Cabeza','Otro','Otro','Otros agentes no clasificados','Golpe o contusion o aplastamiento','No vio puerta cerrada de vidrio se golpea',''],
    [2017,'2017-12-14','diciembre','Barranquilla','At','Alvaro Martinez Chamorro','CC 1044392702','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Ojo','Otro','Otras áreas comunes','Otros agentes no clasificados','Otro','Reciclando basura agua contaminada cae en ojo izquierdo',''],
    [2017,'2017-11-30','noviembre','Barranquilla','Ep','Rafael enrique Diaz Navarro','CC 8779253','Supernumerario','','Ep','Cerrado','NO','Sin Definir','Sin Definir','Sin Definir','Sin Definir','Sin Definir','Enfermedad laboral registrada',''],
    [2017,'2017-06-09','junio','Barranquilla','Ep','Dalcy Olivares Lascarro','CC 22509141','Supernumerario','','Ep','Cerrado','NO','Sin Definir','Sin Definir','Sin Definir','Sin Definir','Sin Definir','Enfermedad laboral registrada',''],
    [2018,'2018-05-21','mayo','Barranquilla','At','Carlos Alcazar Jimenez','CC 72282783','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Ojo','Exposicion ocontacto con sustancias noci','Otras áreas comunes','Otros agentes no clasificados','Otro','Limpieza con cloro sin gafas salpica ojo izquierdo',''],
    [2018,'2018-06-27','junio','Barranquilla','At','Victor Molina Cabarcas','CC 3731132','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Otro','Otras áreas comunes','Herramientas, implementos o utensilios','Herida','Repicando matas con machete se resbala herida muneca',''],
    [2018,'2018-07-07','julio','Barranquilla','At','Yusef Amaya Molina','CC 1044391162','Ayudante de mantenimiento','Propios del trabajo','Leve','Cerrado','NO','Manos','Otro','Otras áreas comunes','Herramientas, implementos o utensilios','Amputacion o enucleacion','Prendiendo compresor rueda de metal presiona dedo',''],
    [2018,'2018-07-19','julio','Tubara','At','Jeiner Duran Blanco','CC 1048204533','Supernumerario','Deportivo','Muy leve','Cerrado','NO','Miembros inferiores','Caida de personas','Areas recreativas o deportivas','Otros agentes no clasificados','Torcedura, esguince, desgarro muscular,','Campeonato futbol interno choque con companero',''],
    [2018,'2018-07-19','julio','Juan de acosta','At','Adolfo Jimenez Padilla','CC 72122335','Ayudante de mantenimiento','Deportivo','Leve','Cerrado','NO','Miembros superiores','Caida de personas','Areas recreativas o deportivas','Otros agentes no clasificados','Torcedura, esguince, desgarro muscular,','Jugando futbol tropieza cae sobre muneca izquierda',''],
    [2018,'2018-08-18','agosto','Juan de acosta','At','Reynaldo Charris Molina','CC 1044391599','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Miembros inferiores','Caida de personas','Areas recreativas o deportivas','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Recogiendo carpas se resbala cae de espalda trauma coxis',''],
    [2018,'2018-09-02','septiembre','Juan de acosta','At','Hugo Molina Rocha','CC 72122335','Cocinero','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Otro','Otro','Herramientas, implementos o utensilios','Herida','Cortando limones cuchillo se desliza herida dedo',''],
    [2019,'2019-03-12','marzo','Barranquilla','At','Miguelangel Carrillo De la rosa','CC 1093311541','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Cabeza','Pisadas,choques o golpes .','Otras áreas comunes','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Portando equipo de sonido golpea con estructura',''],
    [2019,'2019-05-14','mayo','Barranquilla','At','Luis Gabriel Torres','CC 1093311541','Supernumerario','Deportivo','Muy leve','Cerrado','NO','Miembros inferiores','Pisadas,choques o golpes .','Areas recreativas o deportivas','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Futbol interno choque con companero golpea pierna',''],
    [2019,'2019-06-14','junio','Barranquilla','At','Carlos Eduardo Gomez','CC 72282783','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Manos','Caida de objetos','Areas de produccion','Herramientas, implementos o utensilios','Herida','Cortando cebolla con cuchillo se corta dedo',''],
    [2019,'2019-06-26','junio','Barranquilla','At','Jorge Arrieta','CC 8699499','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Miembros superiores','Caida de objetos','Escaleras','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Subiendo escaleras con equipo tropieza golpea hombro',''],
    [2019,'2019-07-11','julio','Barranquilla','At','Jhonattan Atencio','CC 1004220358','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Pies','Caida de personas','Otras áreas comunes','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Caminando resbala con piso mojado se golpea pie',''],
    [2019,'2019-07-24','julio','Barranquilla','At','Fernando Buelvas','CC 1093312548','Supernumerario','Deportivo','Leve','Cerrado','NO','Miembros inferiores','Pisadas,choques o golpes .','Areas recreativas o deportivas','Ambiente de trabajo (incluye superficies','Torcedura, esguince, desgarro muscular,','Futbol interno pisa mal lesionando rodilla derecha',''],
    [2019,'2019-08-14','agosto','Barranquilla','At','Jesus Maria Villa','CC 72126740','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Manos','Exposicion o contacto con temperatura ex','Areas de produccion','Herramientas, implementos o utensilios','Quemadura','Manipulando plancha caliente se quema mano derecha',''],
    [2019,'2019-09-09','septiembre','Barranquilla','At','Santiago De la hoz','CC 1140834571','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Otro','Otras áreas comunes','Herramientas, implementos o utensilios','Herida','Cortando vegetales cuchillo se resbala herida dedo',''],
    [2019,'2019-09-16','septiembre','Barranquilla','At','Miguelangel Carrillo','CC 1093311541','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Pies','Caida de personas','Areas recreativas o deportivas','Ambiente de trabajo (incluye superficies','Golpe o contusion o aplastamiento','Caminando en area recreativa resbala golpea pie',''],
    [2021,'2021-07-15','julio','Barranquilla','At','Carlos Alcazar Jimenez','CC 72282783','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Ojo','Exposicion ocontacto con sustancias noci','Otras áreas comunes','Otros agentes no clasificados','Otro','Salpica liquido de limpieza en ojo derecho',''],
    [2022,'2022-06-06','junio','Barranquilla','At','Kevin Arrieta Llanos','CC 1093316548','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Pisadas,choques o golpes .','Otras áreas comunes','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Golpe con puerta en mano',''],
    [2022,'2022-06-17','junio','Barranquilla','At','Miguelangel Carrillo','CC 1093311541','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Pies','Caida de personas','Otras áreas comunes','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Resbala bajando escalon golpea pie derecho',''],
    [2022,'2022-06-22','junio','Barranquilla','At','Jairo De la ossa','CC 1093321548','Supernumerario','Deportivo','Alta inmediata','Cerrado','NO','Miembros inferiores','Pisadas,choques o golpes .','Areas recreativas o deportivas','Otros agentes no clasificados','Torcedura, esguince, desgarro muscular,','Futbol interno pisa mal lesion tobillo derecho',''],
    [2022,'2022-07-01','julio','Barranquilla','At','Luis Torres','CC 72282783','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Caida de objetos','Areas de produccion','Herramientas, implementos o utensilios','Herida','Cortando ingredientes cuchillo se resbala',''],
    [2022,'2022-07-08','julio','Barranquilla','At','Jesus Manuel Sierra','CC 1093318874','Supernumerario','Deportivo','Muy leve','Cerrado','NO','Pies','Pisadas,choques o golpes .','Areas recreativas o deportivas','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Futbol interno choque companero golpea pie',''],
    [2022,'2022-07-15','julio','Barranquilla','At','Fernando Buelvas','CC 1093312548','Supernumerario','Deportivo','Muy leve','Cerrado','NO','Miembros inferiores','Caida de personas','Areas recreativas o deportivas','Ambiente de trabajo (incluye superficies','Torcedura, esguince, desgarro muscular,','Futbol interno cae lesionando rodilla',''],
    [2022,'2022-07-22','julio','Barranquilla','At','Carlos Mejia','CC 1093317777','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Cabeza','Caida de objetos','Areas de produccion','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Objeto cae desde estante golpea cabeza',''],
    [2022,'2022-07-29','julio','Barranquilla','At','Alexis Munoz','CC 1093319999','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Otro','Otras áreas comunes','Herramientas, implementos o utensilios','Herida','Manipulando herramientas cortantes herida mano',''],
    [2022,'2022-08-05','agosto','Barranquilla','At','David Ospino','CC 1093320001','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Pies','Pisadas,choques o golpes .','Escaleras','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Bajando escaleras tropieza golpea pie',''],
    [2022,'2022-08-19','agosto','Barranquilla','At','Andres Salgado','CC 1093321234','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Manos','Caida de objetos','Otras áreas comunes','Herramientas, implementos o utensilios','Herida','Objeto pesado cae sobre mano',''],
    [2022,'2022-08-26','agosto','Barranquilla','At','Ricardo Perez','CC 1093322567','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Pies','Caida de personas','Otras áreas comunes','Otros agentes no clasificados','Torcedura, esguince, desgarro muscular,','Caminando resbala torcedura tobillo',''],
    [2022,'2022-09-09','septiembre','Barranquilla','At','Javier Robles','CC 1093323000','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Cabeza','Pisadas,choques o golpes .','Escaleras','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Subiendo escaleras golpea cabeza con borde',''],
    [2022,'2022-10-14','octubre','Barranquilla','At','Daniel Castillo','CC 1093324567','Supernumerario','Deportivo','Leve','Cerrado','NO','Miembros inferiores','Pisadas,choques o golpes .','Areas recreativas o deportivas','Ambiente de trabajo (incluye superficies','Torcedura, esguince, desgarro muscular,','Futbol interno lesion rodilla izquierda',''],
    [2022,'2022-10-28','octubre','Barranquilla','At','Miguelangel Carrillo','CC 1093311541','Supernumerario','Propios del trabajo','Muy leve','Abierto','NO','Manos','Otro','Otras áreas comunes','Herramientas, implementos o utensilios','Herida','Herida leve en mano con utensilio',''],
    [2022,'2022-11-11','noviembre','Barranquilla','At','Carlos Alcazar','CC 72282783','Supernumerario','Propios del trabajo','Muy leve','Abierto','NO','Cabeza','Otro','Otras áreas comunes','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Golpe en cabeza con estructura',''],
    [2023,'2023-08-14','agosto','Barranquilla','At','Luis Gabriel Torres','CC 72282783','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Pies','Pisadas,choques o golpes .','Otras áreas comunes','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Caminando golpea pie con objeto',''],
    [2023,'2023-09-22','septiembre','Barranquilla','At','Jesus Villa','CC 72126740','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Manos','Caida de personas','Escaleras','Herramientas, implementos o utensilios','Herida','Cayendo en escalera protege con mano se corta',''],
    [2023,'2023-10-10','octubre','Barranquilla','At','Fernando Buelvas','CC 1093312548','Supernumerario','Deportivo','Leve','Cerrado','NO','Miembros inferiores','Caida de personas','Areas recreativas o deportivas','Ambiente de trabajo (incluye superficies','Torcedura, esguince, desgarro muscular,','Futbol interno cae lesionando tobillo',''],
    [2024,'2024-01-15','enero','Barranquilla','At','Carlos Alcazar','CC 72282783','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Otro','Areas de produccion','Herramientas, implementos o utensilios','Herida','Cortando con cuchillo herida leve en mano',''],
    [2024,'2024-02-23','febrero','Barranquilla','At','Jorge Arrieta','CC 8699499','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Pies','Pisadas,choques o golpes .','Otras áreas comunes','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Resbala golpea pie contra mueble',''],
    [2024,'2024-03-08','marzo','Barranquilla','At','Kevin Arrieta','CC 1093316548','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Cabeza','Caida de objetos','Areas de produccion','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Objeto cae golpea cabeza',''],
    [2024,'2024-04-12','abril','Barranquilla','At','Daniel Castillo','CC 1093324567','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Pisadas,choques o golpes .','Otras áreas comunes','Herramientas, implementos o utensilios','Golpe o contusion o aplastamiento','Golpe en mano con herramienta',''],
    [2024,'2024-05-20','mayo','Barranquilla','At','Miguelangel Carrillo','CC 1093311541','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Pies','Caida de personas','Escaleras','Ambiente de trabajo (incluye superficies','Torcedura, esguince, desgarro muscular,','Bajando escaleras pisa mal torcedura tobillo',''],
    [2024,'2024-06-14','junio','Barranquilla','At','Alexis Munoz','CC 1093319999','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Ojo','Exposicion ocontacto con sustancias noci','Areas de produccion','Otros agentes no clasificados','Otro','Salpica quimico en ojo durante limpieza',''],
    [2024,'2024-06-28','junio','Barranquilla','At','Ricardo Perez','CC 1093322567','Supernumerario','Deportivo','Muy leve','Cerrado','NO','Miembros inferiores','Pisadas,choques o golpes .','Areas recreativas o deportivas','Ambiente de trabajo (incluye superficies','Golpe o contusion o aplastamiento','Futbol interno golpe en pierna',''],
    [2024,'2024-07-05','julio','Barranquilla','At','David Ospino','CC 1093320001','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Exposicion o contacto con temperatura ex','Areas de produccion','Herramientas, implementos o utensilios','Quemadura','Quemadura leve al tocar superficie caliente',''],
    [2024,'2024-08-09','agosto','Barranquilla','At','Andres Salgado','CC 1093321234','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Cabeza','Caida de objetos','Otras áreas comunes','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Objeto cae desde anaquel golpea cabeza',''],
    [2024,'2024-08-23','agosto','Barranquilla','At','Javier Robles','CC 1093323000','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Pies','Caida de personas','Otras áreas comunes','Otros agentes no clasificados','Luxacion','Cayendo luxacion de pie',''],
    [2024,'2024-09-13','septiembre','Barranquilla','At','Carlos Mejia','CC 1093317777','Supernumerario','Propios del trabajo','Alta inmediata','Cerrado','NO','Miembros superiores','Sobreesfuerzo, esfuerzo excesivo o falso','Areas de produccion','Herramientas, implementos o utensilios','Torcedura, esguince, desgarro muscular,','Levantando objeto pesado esfuerzo excesivo hombro',''],
    [2024,'2024-10-04','octubre','Barranquilla','At','Luis Torres','CC 72282783','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Caida de objetos','Almacenes o depositos','Herramientas, implementos o utensilios','Herida','Caja cae sobre mano causando herida',''],
    [2024,'2024-10-18','octubre','Barranquilla','At','Jesus Manuel Sierra','CC 1093318874','Supernumerario','Deportivo','Muy leve','Cerrado','NO','Miembros inferiores','Pisadas,choques o golpes .','Areas recreativas o deportivas','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Futbol interno golpe en rodilla',''],
    [2024,'2024-11-08','noviembre','Barranquilla','At','Fernando Buelvas','CC 1093312548','Supernumerario','Propios del trabajo','Muy leve','Abierto','NO','Pies','Pisadas,choques o golpes .','Escaleras','Otros agentes no clasificados','Golpe o contusion o aplastamiento','Tropieza en escalera golpea pie',''],
    [2024,'2024-12-06','diciembre','Barranquilla','At','Daniel Castillo','CC 1093324567','Supernumerario','Propios del trabajo','Muy leve','Cerrado','NO','Manos','Otro','Areas de produccion','Herramientas, implementos o utensilios','Herida','Herida leve con utensilio cortante',''],
  ];

  /* ---- Almacén mutable de datos (IPC o fallback a muestra) ---- */
  let DATA = [];

  /* ---- Estado del módulo ---- */
  const moduleState = {
    companyName: '',
    isLoaded: false,
    isEmpty: false,
    usingSampleData: false,
    archivo: '',          // 📦 1230: el Excel que se está leyendo
    rutaArchivo: '',     // 📦 1231: la ruta completa (para abrir la carpeta)          // 📦 1230: el Excel que se está leyendo
    ultimaRutaLeida: '', // 📦1240: el Excel que se acaba de leer (no se relee)
    ultimaLecturaTs: 0   // 📦1240: cuándo se leyó (para no releerlo)
  };

  /* ---- Definición de columnas ---- */
  // 📦 1230 · La forma del registro (19 valores) es un CONTRATO con el
  // lector (utils/registroEstadisticoExcel.js) y con los índices que usa el render.
  // 📦 1230: fuera la columna Sexo (el Excel de Colmena no la trae y la base
  // de personal tampoco la tiene) y entra Días IT (que sí trae).
  const COLUMNS = [
    { key: 0, label: 'Año' },
    { key: 1, label: 'Fecha' },
    { key: 2, label: 'Mes' },
    { key: 3, label: 'Ciudad' },
    { key: 4, label: 'Evento' },
    { key: 5, label: 'Nombre Completo' },
    { key: 6, label: 'Identificación' },
    { key: 7, label: 'Cargo' },
    { key: 8, label: 'Tipo Evento' },
    { key: 9, label: 'Severidad' },
    { key: 10, label: 'Estado' },
    { key: 11, label: 'Mortal' },
    { key: 12, label: 'Parte Afectada' },
    { key: 13, label: 'Mecanismo' },
    { key: 14, label: 'Lugar' },
    { key: 15, label: 'Agente' },
    { key: 16, label: 'Tipo Lesión' },
    { key: 17, label: 'Descripción' },
    { key: 18, label: 'Días IT' },
  ];

  const MONTHS = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const MONTH_SHORT = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

  /* ==========================================================
     HELPERS DE EMPRESA Y CARGA DE DATOS
     ========================================================== */

  function getCurrentCompany() {
    if (window.currentCompany && window.currentCompany !== 'default_company') return window.currentCompany;
    if (window.rendererState && window.rendererState.selectedCompany) return window.rendererState.selectedCompany;
    if (window.currentModule && window.currentModule.company) return window.currentModule.company;
    const domEl = document.getElementById('company-name');
    if (domEl && domEl.textContent && domEl.textContent.trim() !== 'Empresa') return domEl.textContent.trim();
    return localStorage.getItem('currentCompanyName') || '';
  }

  // 📦1238: `rutaPreferida` es el Excel que se acaba de descargar de la ARL.
  // Si viene, se lee ESA ruta exacta (aunque otro archivo de la carpeta tenga
  // un mtime mas nuevo); si no viene, se busca el mas reciente como siempre.
  /**
   * 📦1240 — El error del IPC viene como objeto {code, message}. Con
   * String(error) salia "[object Object]" y el owner veia un error rojo sin
   * saber que habia pasado: ahora se muestra el mensaje de verdad.
   */
  function _textoError(error) {
    if (!error) return 'error del IPC';
    if (typeof error === 'string') return error;
    if (typeof error.message === 'string' && error.message) {
      return error.code ? (String(error.code) + ': ' + error.message) : error.message;
    }
    try { return JSON.stringify(error); } catch (e) { return String(error); }
  }

  /**
   * 📦1239 — Cuando la lectura viene de una descarga, la app AVISA que ya leyo
   * el Excel y que la tabla quedo actualizada (no solo que se descargo).
   */
  function _avisoLectura(rutaPreferida, result, motivo) {
    if (!rutaPreferida) return;                 // solo tras una descarga
    const archivo = (result && result.file) ||
      (result && result.ruta ? String(result.ruta).split(/[\\/]/).pop() : '') ||
      'el Excel descargado';
    const donde = (result && result.ruta) ? result.ruta : rutaPreferida;
    if (result && result.success && result.data && result.data.length > 0) {
      const n = result.data.length;
      mostrarAvisoArl(
        'Excel leido y tabla actualizada (' + n + ' registro' + (n === 1 ? '' : 's') + ')',
        donde,
        donde ? carpetaDe(donde) : '',
        false
      );
      return;
    }
    if (result && result.success && result.isEmpty) {
      mostrarAvisoArl('Excel leido (sin registros)', donde, donde ? carpetaDe(donde) : '', false);
      return;
    }
    mostrarAvisoArl(
      'No se pudo leer el Excel',
      (motivo ? motivo + ': ' : '') + 'se muestran datos de muestra. Archivo: ' + archivo,
      '',
      true
    );
  }
  async function cargarDatosEmpresa(rutaPreferida) {
    // 📦1240: la misma descarga se pide dos veces (el aviso de estado y el
    // fin del export): el archivo recien leido NO se relee, asi que el
    // aviso de "leido y tabla actualizada" sale UNA sola vez.
    if (rutaPreferida && moduleState.ultimaRutaLeida === rutaPreferida &&
        (Date.now() - moduleState.ultimaLecturaTs) < 5000) {
      const cargando = document.getElementById('kLoadingState');
      if (cargando) cargando.style.display = 'none';
      return;
    }
    if (rutaPreferida) {
      moduleState.ultimaRutaLeida = rutaPreferida;
      moduleState.ultimaLecturaTs = Date.now();
    }
    const companyName = getCurrentCompany();
    moduleState.companyName = companyName;

    const chip = document.getElementById('kCompanyName');
    if (chip) chip.textContent = companyName || '';

    const loading = document.getElementById('kLoadingState');
    const content = document.getElementById('kDataContent');
    const empty = document.getElementById('kEmptyState');
    if (loading) loading.style.display = 'flex';
    if (content) content.style.display = 'none';
    if (empty) empty.style.display = 'none';

    if (!companyName || !window.electronAPI || !window.electronAPI.registroEstadisticoCargarDatos) {
      DATA = SAMPLE_DATA.slice();
      moduleState.usingSampleData = true;
      moduleState.isEmpty = false;
      _finalizarCarga();
      return;
    }

    try {
      const result = await window.electronAPI.registroEstadisticoCargarDatos(
        companyName,
        (typeof rutaPreferida === 'string' && rutaPreferida) ? rutaPreferida : null
      );
      if (result.success && result.data && result.data.length > 0) {
        DATA = result.data;
        moduleState.isEmpty = false;
        moduleState.usingSampleData = false;
        // 📦 1230: el archivo del que salión los datos (el de la ARL o el de la empresa)
        moduleState.archivo = result.file || '';
        // 📦 1231: la ruta completa (dónde está el archivo de verdad).
        moduleState.rutaArchivo = result.ruta || '';
        // 📦1239: la app dice que leyo el Excel y que la tabla quedo al dia.
        _avisoLectura(rutaPreferida || '', result, '');
        if (result.avisos && result.avisos.length) {
          console.warn('[3.2.3] ' + result.avisos.join(' | '));
        }
      } else if (result.success && result.isEmpty) {
        DATA = [];
        moduleState.isEmpty = true;
        moduleState.usingSampleData = false;
        moduleState.archivo = '';
        _avisoLectura(rutaPreferida || '', result, '');
      } else {
        // 📦1240: el motivo se lee del objeto {code, message}: antes salia
        // "[object Object]" y el owner no sabia que habia pasado.
        const motivo = _textoError(result.error);
        console.warn('[3.2.3] IPC error, usando datos de muestra:', motivo);
        moduleState.ultimaRutaLeida = '';
        moduleState.ultimaLecturaTs = 0;
        _avisoLectura(rutaPreferida || '', result, motivo);
        DATA = SAMPLE_DATA.slice();
        moduleState.usingSampleData = true;
        moduleState.isEmpty = false;
      }
    } catch (err) {
      console.error('[3.2.3] Error al cargar datos:', err);
      _avisoLectura(rutaPreferida || '', null, String((err && err.message) || err));
      DATA = SAMPLE_DATA.slice();
      moduleState.usingSampleData = true;
      moduleState.isEmpty = false;
    }

    _finalizarCarga();
  }

  function _finalizarCarga() {
    const loading = document.getElementById('kLoadingState');
    const content = document.getElementById('kDataContent');
    const empty = document.getElementById('kEmptyState');

    if (loading) loading.style.display = 'none';

    if (moduleState.isEmpty) {
      if (empty) {
        const title = document.getElementById('kEmptyTitle');
        const desc = document.getElementById('kEmptyDesc');
        if (title) title.textContent = `No hay registros para ${moduleState.companyName || 'esta empresa'}`;
        if (desc) desc.textContent = 'No se encontró el archivo Excel en la carpeta "3.2.3 Registro Estadístico". Crea el archivo o carga los datos de muestra para continuar.';
        empty.style.display = 'flex';
      }
    } else {
      if (content) content.style.display = 'block';
      populateTableFilters();
      renderTable();
      updateTabBadges();
      populateDashFilters();
    }
    // 📦 1230: el chip dice qué archivo se está leyendo.
    const fuente = document.getElementById('kFuenteArchivo');
    pintarFuente();

    moduleState.isLoaded = true;
  }

  /* ==========================================================
     TABLA DE DATOS (Vista de Datos)
     ========================================================== */
  const PAGE_SIZE_VENTANA = 15;
  const PAGE_SIZE_MAXIMIZADA = 50;
  const ANCHO_MAXIMIZADO = 1360;  // mismo umbral de "maximizada" que usa el repo
  const _sesion = {};             // identifica ESTA carga del módulo
  let _ventanaMaximizada = false; // estado real de la ventana (se consulta a Electron, asíncrono)
  let _timerResize = null;

  const tState = {
    search: '',
    filters: { anio: '', severidad: '', evento: '', ciudad: '' },
    sort: { col: -1, asc: true },
    page: 1,
    pageSize: PAGE_SIZE_VENTANA,
  };

  /* ---- Paginación adaptativa: 15 filas en ventana, 50 maximizada ---- */
  function esVentanaMaximizada() {
    return _ventanaMaximizada === true || (window.innerWidth || 0) >= ANCHO_MAXIMIZADO;
  }

  // Ajusta el tamaño de página al estado de la ventana. Devuelve true si cambió.
  function sincronizarPageSize() {
    const nuevo = esVentanaMaximizada() ? PAGE_SIZE_MAXIMIZADA : PAGE_SIZE_VENTANA;
    if (nuevo === tState.pageSize) return false;
    tState.pageSize = nuevo;
    // Al volver a 15 puede que la página actual ya no exista: se recorta al último posible
    const paginas = Math.ceil(getFilteredData().length / tState.pageSize) || 1;
    if (tState.page > paginas) tState.page = paginas;
    return true;
  }

  function aplicarPageSize() {
    if (!document.getElementById('kTableBody')) return; // el módulo ya no está montado
    if (sincronizarPageSize()) renderTable();
  }

  function consultarVentanaMaximizada() {
    const api = window.electronAPI;
    // sin puente Electron (vista suelta) la decisión queda en el ancho, que sí se mide
    if (!api || typeof api.isMaximized !== 'function') return;
    api.isMaximized().then(function (m) {
      if (window.__kairS323Sesion !== _sesion) return; // una carga vieja no pinta encima de la nueva
      _ventanaMaximizada = m === true;
      aplicarPageSize();
    }).catch(function () {
      console.debug('[3.2.3] no se pudo leer el estado de la ventana; se usa el ancho');
    });
  }

  function alRedimensionar() {
    aplicarPageSize();                                     // por ancho: síncrono, al instante
    clearTimeout(_timerResize);
    _timerResize = setTimeout(consultarVentanaMaximizada, 150); // por estado de la ventana
  }

  function getFilteredData() {
    let rows = DATA.slice();
    const f = tState.filters;
    if (f.anio) rows = rows.filter(r => String(r[0]) === f.anio);
    if (f.severidad) rows = rows.filter(r => r[9] === f.severidad);
    if (f.evento) rows = rows.filter(r => r[4] === f.evento);
    if (f.ciudad) rows = rows.filter(r => r[3] === f.ciudad);
    if (tState.search) {
      const s = tState.search.toLowerCase();
      rows = rows.filter(r =>
        r[5].toLowerCase().includes(s) ||
        r[6].toLowerCase().includes(s) ||
        r[7].toLowerCase().includes(s) ||
        r[17].toLowerCase().includes(s)
      );
    }
    if (tState.sort.col >= 0) {
      const c = tState.sort.col;
      const a = tState.sort.asc ? 1 : -1;
      rows.sort((x, y) => {
        const vx = x[c], vy = y[c];
        if (typeof vx === 'number') return (vx - vy) * a;
        return String(vx).localeCompare(String(vy)) * a;
      });
    }
    return rows;
  }

  function escHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function badgeHtml(col, val) {
    if (col === 4) return `<span class="kair-s323-badge ${val === 'At' ? 'kair-s323-badge-at' : 'kair-s323-badge-ep'}">${val === 'At' ? 'AT' : 'EP'}</span>`;
    if (col === 9) {
      const cls = val === 'Muy leve' ? 'kair-s323-badge-muy-leve' : val === 'Alta inmediata' ? 'kair-s323-badge-alta' : val === 'Leve' ? 'kair-s323-badge-leve' : val === 'Severo' ? 'kair-s323-badge-severo' : 'kair-s323-badge-ep-sev';
      return `<span class="kair-s323-badge ${cls}">${val}</span>`;
    }
    if (col === 10) return `<span class="kair-s323-badge ${val === 'Cerrado' ? 'kair-s323-badge-cerrado' : 'kair-s323-badge-abierto'}">${val}</span>`;
    if (col === 8) {
      if (!val) return '<span class="kair-s323-badge kair-s323-badge-ep-sev">N/A</span>';
      return `<span class="kair-s323-badge ${val === 'Deportivo' ? 'kair-s323-badge-deportivo' : 'kair-s323-badge-laboral'}">${val}</span>`;
    }
    if (col === 11) return `<span class="kair-s323-badge ${val === 'SI' ? 'kair-s323-badge-severo' : 'kair-s323-badge-cerrado'}">${val}</span>`;
    return escHtml(String(val));
  }

  function renderTableHead() {
    const el = document.getElementById('kTableHead');
    if (!el) return;
    let html = '<tr>';
    COLUMNS.forEach((col, i) => {
      const sorted = tState.sort.col === i;
      const arrow = sorted ? (tState.sort.asc ? '▲' : '▼') : '⇅';
      html += `<th class="${sorted ? 'sorted' : ''}" data-col="${i}">${col.label}<span class="k-sort-icon">${arrow}</span></th>`;
    });
    html += '</tr>';
    el.innerHTML = html;
    el.querySelectorAll('th').forEach(th => {
      th.addEventListener('click', () => {
        const c = parseInt(th.dataset.col);
        if (tState.sort.col === c) tState.sort.asc = !tState.sort.asc;
        else { tState.sort.col = c; tState.sort.asc = true; }
        tState.page = 1;
        renderTable();
      });
    });
  }

  function renderTableBody() {
    const allData = getFilteredData();
    const el = document.getElementById('kTableBody');
    if (!el) return 0;
    const start = (tState.page - 1) * tState.pageSize;
    const page = allData.slice(start, start + tState.pageSize);
    let html = '';
    page.forEach((r, localIdx) => {
      const globalIdx = start + localIdx;
      html += `<tr class="k-clickable-row" data-record-idx="${globalIdx}">`;
      COLUMNS.forEach((col, i) => {
        const badgeCols = [4, 8, 9, 10, 11];
        html += `<td>${badgeCols.includes(i) ? badgeHtml(i, r[i]) : escHtml(String(r[i]))}</td>`;
      });
      html += '</tr>';
    });
    if (!page.length) html = `<tr><td colspan="19" style="text-align:center;color:var(--k-text-muted);padding:30px;">No se encontraron registros</td></tr>`;
    el.innerHTML = html;

    el.querySelectorAll('.k-clickable-row').forEach(tr => {
      tr.addEventListener('click', () => {
        const idx = parseInt(tr.dataset.recordIdx);
        const filtered = getFilteredData();
        if (filtered[idx]) openRecordModal(filtered[idx]);
      });
    });

    return allData.length;
  }

  function renderPagination(total) {
    const el = document.getElementById('kPagination');
    if (!el) return;
    const pages = Math.ceil(total / tState.pageSize) || 1;
    const start = (tState.page - 1) * tState.pageSize + 1;
    const end = Math.min(tState.page * tState.pageSize, total);
    let html = `<span>Mostrando ${total ? start : 0}–${end} de ${total} registros</span>`;
    html += '<div class="k-page-btns">';
    html += `<button class="k-page-btn" data-p="prev" ${tState.page <= 1 ? 'disabled' : ''}>‹ Anterior</button>`;
    const maxShow = 7;
    let pStart = Math.max(1, tState.page - 3);
    let pEnd = Math.min(pages, pStart + maxShow - 1);
    pStart = Math.max(1, pEnd - maxShow + 1);
    for (let p = pStart; p <= pEnd; p++) {
      html += `<button class="k-page-btn ${p === tState.page ? 'active' : ''}" data-p="${p}">${p}</button>`;
    }
    html += `<button class="k-page-btn" data-p="next" ${tState.page >= pages ? 'disabled' : ''}>Siguiente ›</button>`;
    html += '</div>';
    el.innerHTML = html;
    el.querySelectorAll('.k-page-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const v = btn.dataset.p;
        if (v === 'prev') tState.page = Math.max(1, tState.page - 1);
        else if (v === 'next') tState.page = Math.min(pages, tState.page + 1);
        else tState.page = parseInt(v);
        renderTable();
      });
    });
  }

  function renderTable() {
    renderTableHead();
    const total = renderTableBody();
    renderPagination(total);
  }

  function populateTableFilters() {
    const ids = ['kFilterAnio','kFilterSeveridad','kFilterEvento','kFilterCiudad'];
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) while (el.options.length > 1) el.remove(1);
    });

    const anios = [...new Set(DATA.map(r => r[0]))].sort();
    const selAnio = document.getElementById('kFilterAnio');
    if (selAnio) anios.forEach(a => { const o = document.createElement('option'); o.value = a; o.textContent = a; selAnio.appendChild(o); });

    const sevs = [...new Set(DATA.map(r => r[9]))].sort();
    const selSev = document.getElementById('kFilterSeveridad');
    if (selSev) sevs.forEach(s => { const o = document.createElement('option'); o.value = s; o.textContent = s; selSev.appendChild(o); });

    const evts = [...new Set(DATA.map(r => r[4]))].sort();
    const selEvt = document.getElementById('kFilterEvento');
    if (selEvt) evts.forEach(e => { const o = document.createElement('option'); o.value = e; o.textContent = e === 'At' ? 'Accidente de Trabajo' : 'Enfermedad Laboral'; selEvt.appendChild(o); });

    const ciuds = [...new Set(DATA.map(r => r[3]))].sort();
    const selCiu = document.getElementById('kFilterCiudad');
    if (selCiu) ciuds.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; selCiu.appendChild(o); });
  }

  function bindTableEvents() {
    const si = document.getElementById('kSearchInput');
    if (si) si.addEventListener('input', e => { tState.search = e.target.value; tState.page = 1; renderTable(); });
    const fa = document.getElementById('kFilterAnio');
    if (fa) fa.addEventListener('change', e => { tState.filters.anio = e.target.value; tState.page = 1; renderTable(); });
    const fs = document.getElementById('kFilterSeveridad');
    if (fs) fs.addEventListener('change', e => { tState.filters.severidad = e.target.value; tState.page = 1; renderTable(); });
    const fe = document.getElementById('kFilterEvento');
    if (fe) fe.addEventListener('change', e => { tState.filters.evento = e.target.value; tState.page = 1; renderTable(); });
    const fc = document.getElementById('kFilterCiudad');
    if (fc) fc.addEventListener('change', e => { tState.filters.ciudad = e.target.value; tState.page = 1; renderTable(); });
  }

  /* ==========================================================
     TAB BADGES
     ========================================================== */
  function updateTabBadges() {
    const count = DATA.length;
    const b1 = document.getElementById('kTabBadgeDatos');
    const b2 = document.getElementById('kTabBadgeTablero');
    if (b1) b1.textContent = count;
    if (b2) b2.textContent = count;
  }

  /* ==========================================================
     MODAL DE DETALLE
     ========================================================== */
  function openRecordModal(record) {
    const backdrop = document.getElementById('kModalBackdrop');
    const grid = document.getElementById('kModalGrid');
    if (!backdrop || !grid) return;

    const fields = [
      { label: 'Año', value: record[0], full: false },
      { label: 'Fecha', value: record[1], full: false },
      { label: 'Mes', value: record[2], full: false },
      { label: 'Ciudad', value: record[3], full: false },
      { label: 'Tipo de Evento', value: record[4] === 'At' ? 'Accidente de Trabajo (AT)' : record[4] === 'Ep' ? 'Enfermedad Laboral (EP)' : record[4], full: false },
      { label: 'Nombre Completo', value: record[5], full: false },
      { label: 'Identificación', value: record[6], full: false },
      { label: 'Cargo', value: record[7], full: false },
      { label: 'Clasificación Evento', value: record[8] || 'N/A', full: false },
      { label: 'Severidad', value: record[9], full: false },
      { label: 'Estado', value: record[10], full: false },
      { label: 'Mortal', value: record[11], full: false },
      { label: 'Parte Afectada', value: record[12], full: false },
      { label: 'Mecanismo', value: record[13], full: true },
      { label: 'Lugar del Evento', value: record[14], full: false },
      { label: 'Agente Causante', value: record[15], full: true },
      { label: 'Tipo de Lesión', value: record[16], full: false },
      { label: 'Descripción del Evento', value: record[17], full: true },
      { label: 'Días IT', value: record[18], full: false },
    ];

    grid.innerHTML = fields.map(f => `
      <div class="kair-s323-modal-field ${f.full ? 'full-width' : ''}">
        <div class="kair-s323-modal-field-label">${escHtml(f.label)}</div>
        <div class="kair-s323-modal-field-value">${escHtml(String(f.value || '—'))}</div>
      </div>
    `).join('');

    const title = document.getElementById('kModalTitle');
    if (title) title.textContent = `${record[5]} — ${record[1]}`;
    backdrop.style.display = 'flex';
  }

  function closeModal() {
    const backdrop = document.getElementById('kModalBackdrop');
    if (backdrop) backdrop.style.display = 'none';
  }

  function bindModal() {
    const closeBtn = document.getElementById('kModalClose');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    const backdrop = document.getElementById('kModalBackdrop');
    if (backdrop) backdrop.addEventListener('click', e => { if (e.target === backdrop) closeModal(); });
  }

  /* ==========================================================
     EXPORTAR CSV
     ========================================================== */
  function exportCsv() {
    const exportData = getFilteredData();
    if (!exportData.length) return;
    const header = COLUMNS.map(c => `"${c.label}"`).join(',');
    const rows = exportData.map(r =>
      r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')
    );
    const csv = [header, ...rows].join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `registro-estadistico-${(moduleState.companyName || 'empresa').replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ==========================================================
     DASHBOARD ESTADÍSTICO
     ========================================================== */
  let dashCharts = [];

  function getDashFilters() {
    return {
      desde: parseInt(document.getElementById('kDashDesde').value) || 0,
      hasta: parseInt(document.getElementById('kDashHasta').value) || 9999,
      ciudad: document.getElementById('kDashCiudad').value,
      tipoEvento: document.getElementById('kDashTipoEvento').value,
      severidad: document.getElementById('kDashSeveridad').value,
    };
  }

  function filterData(df) {
    return DATA.filter(r => {
      if (r[0] < df.desde || r[0] > df.hasta) return false;
      if (df.ciudad !== 'Todos' && r[3] !== df.ciudad) return false;
      if (df.tipoEvento !== 'Todos' && r[4] !== df.tipoEvento) return false;
      if (df.severidad !== 'Todos' && r[9] !== df.severidad) return false;
      return true;
    });
  }

  function populateDashFilters() {
    if (!DATA.length) return;
    const anios = [...new Set(DATA.map(r => r[0]))].sort();

    const selD = document.getElementById('kDashDesde');
    const selH = document.getElementById('kDashHasta');
    if (selD) {
      while (selD.options.length) selD.remove(0);
      anios.forEach(a => { const o = document.createElement('option'); o.value = a; o.textContent = a; selD.appendChild(o); });
      selD.value = anios[0];
    }
    if (selH) {
      while (selH.options.length) selH.remove(0);
      anios.forEach(a => { const o = document.createElement('option'); o.value = a; o.textContent = a; selH.appendChild(o); });
      selH.value = anios[anios.length - 1];
    }

    const ciuds = [...new Set(DATA.map(r => r[3]))].sort();
    const selC = document.getElementById('kDashCiudad');
    if (selC) {
      while (selC.options.length > 1) selC.remove(1);
      ciuds.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; selC.appendChild(o); });
    }

    const periodText = document.getElementById('kPeriodText');
    if (periodText && anios.length) periodText.textContent = `${anios[0]} – ${anios[anios.length - 1]}`;
  }

  function bindDashEvents() {
    ['kDashDesde','kDashHasta','kDashCiudad','kDashTipoEvento','kDashSeveridad'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', renderDashboard);
    });
    const clearBtn = document.getElementById('kBtnClearFilters');
    if (clearBtn) clearBtn.addEventListener('click', () => {
      const anios = [...new Set(DATA.map(r => r[0]))].sort();
      const selD = document.getElementById('kDashDesde');
      const selH = document.getElementById('kDashHasta');
      if (selD && anios.length) selD.value = anios[0];
      if (selH && anios.length) selH.value = anios[anios.length - 1];
      const sc = document.getElementById('kDashCiudad');
      const se = document.getElementById('kDashTipoEvento');
      const ss = document.getElementById('kDashSeveridad');
      if (sc) sc.value = 'Todos';
      if (se) se.value = 'Todos';
      if (ss) ss.value = 'Todos';
      renderDashboard();
    });
  }

  function destroyCharts() {
    dashCharts.forEach(c => { try { c.destroy(); } catch (e) { /* ignore */ } });
    dashCharts = [];
  }

  function countBy(data, idx) {
    const m = {};
    data.forEach(r => { const k = r[idx] || 'Sin clasificar'; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }

  function trendHtml(curr, prev) {
    if (prev === 0 && curr === 0) return '<span class="k-kpi-trend-neutral">— sin datos previos</span>';
    if (prev === 0) return `<span class="k-kpi-trend-up">▲ nuevo (${curr})</span>`;
    const diff = ((curr - prev) / prev) * 100;
    const cls = diff > 0 ? 'k-kpi-trend-up' : diff < 0 ? 'k-kpi-trend-down' : 'k-kpi-trend-neutral';
    const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '—';
    return `<span class="${cls}">${arrow} ${Math.abs(diff).toFixed(1)}% vs periodo anterior</span>`;
  }

  function getPrevPeriod(df) {
    const span = df.hasta - df.desde + 1;
    return { desde: df.desde - span, hasta: df.hasta - span, ciudad: df.ciudad, tipoEvento: df.tipoEvento, severidad: df.severidad };
  }

  function renderKPIs(data, df) {
    const prevData = filterData(getPrevPeriod(df));
    const total = data.length;
    const atCount = data.filter(r => r[4] === 'At').length;
    const epCount = data.filter(r => r[4] === 'Ep').length;
    const severos = data.filter(r => r[9] === 'Severo' || r[11] === 'SI').length;
    const cerrados = data.filter(r => r[10] === 'Cerrado').length;
    const abiertos = data.filter(r => r[10] === 'Abierto').length;
    const atLab = data.filter(r => r[4] === 'At' && r[8] === 'Propios del trabajo').length;
    const atDep = data.filter(r => r[4] === 'At' && r[8] === 'Deportivo').length;
    const uniqueMonths = new Set(data.map(r => r[2]));
    const tasaXmes = uniqueMonths.size > 0 ? (total / uniqueMonths.size).toFixed(1) : 0;
    const prevAt = prevData.filter(r => r[4] === 'At').length;
    const prevEp = prevData.filter(r => r[4] === 'Ep').length;

    const kpis = [
      { label: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg> Total Eventos', value: total, sub: trendHtml(total, prevData.length), accent: 'primary' },
      { label: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg> Accidentes de Trabajo', value: atCount, sub: `${((atCount / total) * 100 || 0).toFixed(1)}% del total · ${trendHtml(atCount, prevAt)}`, accent: 'info' },
      { label: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> Enfermedades Laborales', value: epCount, sub: trendHtml(epCount, prevEp), accent: 'purple' },
      { label: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg> Severos / Mortales', value: severos, sub: severos > 0 ? '<span class="k-kpi-trend-up">⚠ Requiere atención inmediata</span>' : '<span class="k-kpi-trend-down">✓ Sin casos severos</span>', accent: 'danger' },
      { label: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> Casos Cerrados', value: cerrados, sub: `${((cerrados / total) * 100 || 0).toFixed(1)}% de cierre`, accent: 'success' },
      { label: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> Casos Abiertos', value: abiertos, sub: abiertos > 0 ? `<span class="k-kpi-trend-up">${abiertos} pendiente(s) de cierre</span>` : '<span class="k-kpi-trend-down">Todos cerrados</span>', accent: 'warning' },
      { label: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg> Tasa por Mes', value: tasaXmes, sub: `eventos promedio/mes (${uniqueMonths.size} meses con registro)`, accent: 'primary' },
      { label: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg> Laboral vs Deportivo', value: `${atLab} / ${atDep}`, sub: `Laboral ${((atLab / (atLab + atDep || 1)) * 100).toFixed(0)}% · Deportivo ${((atDep / (atLab + atDep || 1)) * 100).toFixed(0)}%`, accent: 'info' },
    ];

    const grid = document.getElementById('kKpiGrid');
    if (grid) grid.innerHTML = kpis.map(k => `
      <div class="kair-s323-kpi-card">
        <div class="k-kpi-accent-bar kair-s323-kpi-accent-${k.accent}"></div>
        <div class="k-kpi-label">${k.label}</div>
        <div class="k-kpi-value">${k.value}</div>
        <div class="k-kpi-sub">${k.sub}</div>
      </div>
    `).join('');
  }

  function renderSGSST(data, df) {
    const atRecords = data.filter(r => r[4] === 'At');
    const numAT = atRecords.length;
    const numYears = Math.max(df.hasta - df.desde + 1, 1);
    const totalHoras = 200000 * numYears;
    const baselineWorkers = 200;
    let totalDiasPerdidos = 0;
    atRecords.forEach(r => {
      const s = r[9];
      if (s === 'Alta inmediata') totalDiasPerdidos += 1;
      else if (s === 'Leve') totalDiasPerdidos += 3;
      else if (s === 'Severo') totalDiasPerdidos += 15;
    });
    const ifa = totalHoras > 0 ? (numAT / totalHoras) * 1000000 : 0;
    const ig = totalHoras > 0 ? (totalDiasPerdidos / totalHoras) * 1000000 : 0;
    const pa = baselineWorkers > 0 ? (numAT / (baselineWorkers * numYears)) * 100 : 0;
    const ifaS = ifa < 5 ? 'green' : ifa < 15 ? 'yellow' : 'red';
    const igS = ig < 50 ? 'green' : ig < 200 ? 'yellow' : 'red';
    const paS = pa < 3 ? 'green' : pa < 8 ? 'yellow' : 'red';
    const lbl = { green: 'Aceptable', yellow: 'Moderado', red: 'Crítico' };
    const colorOf = s => s === 'green' ? 'var(--k-success)' : s === 'yellow' ? '#e67e00' : 'var(--k-danger)';
    const borderOf = s => s === 'green' ? 'var(--k-success)' : s === 'yellow' ? 'var(--k-warning)' : 'var(--k-danger)';
    const el = document.getElementById('kSgsstGrid');
    if (el) el.innerHTML = [
      { label: 'Índice de Frecuencia de Accidentes (IFA)', val: ifa.toFixed(2), formula: '(No. AT ÷ Horas trabajadas) × 1.000.000', s: ifaS },
      { label: 'Índice de Gravedad (IG)', val: ig.toFixed(2), formula: '(Días perdidos ÷ Horas trabajadas) × 1.000.000', s: igS },
      { label: 'Proporción de Accidentabilidad', val: pa.toFixed(2) + '%', formula: '(No. AT ÷ Total trabajadores expuestos) × 100', s: paS },
    ].map(i => `
      <div class="kair-s323-sgsst-item" style="border-top:3px solid ${borderOf(i.s)}">
        <div class="k-sgsst-label">${i.label}</div>
        <div class="k-sgsst-value" style="color:${colorOf(i.s)}">${i.val}</div>
        <div class="k-sgsst-formula">${i.formula}</div>
        <span class="k-sgsst-status kair-s323-sgsst-${i.s}">${lbl[i.s]}</span>
      </div>
    `).join('');
  }

  function renderAlerts(data) {
    const alerts = [];
    const avgByMonth = data.length / 12;
    countBy(data, 2).forEach(([mes, cnt]) => {
      if (cnt >= avgByMonth * 1.8) alerts.push({ type: 'red', icon: '🔴', title: `Pico en ${mes}`, desc: `Se registraron ${cnt} eventos en ${mes}, por encima del promedio de ${avgByMonth.toFixed(1)} eventos/mes.` });
    });
    const byYear = countBy(data, 0);
    for (let i = 1; i < byYear.length; i++) {
      const prev = byYear[i - 1], curr = byYear[i];
      if (prev[1] > 0 && curr[1] > prev[1] * 1.5) alerts.push({ type: 'orange', icon: '🟠', title: `Aumento significativo en ${curr[0]}`, desc: `${curr[1]} eventos vs ${prev[1]} en ${prev[0]}, un incremento del ${(((curr[1] - prev[1]) / prev[1]) * 100).toFixed(0)}%.` });
    }
    const byCity = countBy(data, 3);
    if (byCity.length > 1 && (byCity[0][1] / data.length) * 100 > 70) alerts.push({ type: 'yellow', icon: '🟡', title: `Concentración en ${byCity[0][0]}`, desc: `El ${((byCity[0][1] / data.length) * 100).toFixed(0)}% de los eventos ocurrieron en ${byCity[0][0]}.` });
    countBy(data, 5).filter(p => p[1] >= 3).forEach(([name, cnt]) => alerts.push({ type: 'red', icon: '🔴', title: `Trabajador recurrente: ${name}`, desc: `Presenta ${cnt} eventos registrados. Se recomienda evaluación de puesto y capacitación.` }));
    countBy(data, 5).filter(p => p[1] === 2).forEach(([name]) => alerts.push({ type: 'blue', icon: '🔵', title: `2 eventos: ${name}`, desc: 'Trabajador con 2 eventos registrados. Monitoreo recomendado.' }));
    const byInjury = countBy(data, 12);
    if (byInjury[0] && byInjury[0][1] >= 10) alerts.push({ type: 'yellow', icon: '🟡', title: 'Parte del cuerpo más afectada', desc: `"${byInjury[0][0]}" concentra ${byInjury[0][1]} eventos (${((byInjury[0][1] / data.length) * 100).toFixed(0)}%).` });
    if (!alerts.length) alerts.push({ type: 'blue', icon: '🔵', title: 'Sin alertas críticas', desc: 'No se detectaron patrones de riesgo significativos en el periodo seleccionado.' });
    const el = document.getElementById('kAlertList');
    if (el) el.innerHTML = alerts.map(a => `
      <div class="kair-s323-alert-item kair-s323-alert-${a.type}">
        <span class="k-alert-icon">${a.icon}</span>
        <div class="k-alert-content">
          <div class="k-alert-title">${a.title}</div>
          <div class="k-alert-desc">${a.desc}</div>
        </div>
      </div>
    `).join('');
  }

  const CHART_COLORS = ['#2057b8','#1bb888','#e7a224','#da5563','#3f7fbf','#6d5bb8','#e08a2e','#2fbfa0','#c0506a','#5b6bd6'];

  function renderCharts(data) {
    destroyCharts();

    // Colores de ejes/leyenda/rejilla según el tema (claro / oscuro).
    // Chart.js usa estos defaults globales para ticks, leyenda y grid.
    const _isDark = (document.documentElement.getAttribute('data-theme') || '').indexOf('dark') === 0;
    Chart.defaults.color = _isDark ? '#98a6bf' : '#748096';
    Chart.defaults.borderColor = _isDark ? 'rgba(255,255,255,0.08)' : 'rgba(20,33,61,0.08)';
    Chart.defaults.font.family = "'DM Sans', system-ui, -apple-system, sans-serif";

    const byYear = countBy(data, 0).sort((a, b) => a[0] - b[0]);
    const avgYear = data.length / Math.max(byYear.length, 1);
    dashCharts.push(new Chart(document.getElementById('kChartByYear'), {
      type: 'bar',
      data: { labels: byYear.map(y => y[0]), datasets: [{ label: 'Eventos', data: byYear.map(y => y[1]), backgroundColor: '#2057b8', borderRadius: 4 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } },
      plugins: [{ id: 'avgLine', afterDatasetsDraw(chart) {
        const { ctx, chartArea: { left, right }, scales: { y } } = chart;
        const yPos = y.getPixelForValue(avgYear);
        ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = '#da5563'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(left, yPos); ctx.lineTo(right, yPos); ctx.stroke();
        ctx.fillStyle = '#da5563'; ctx.font = '11px DM Sans'; ctx.textAlign = 'right';
        ctx.fillText(`Prom: ${avgYear.toFixed(1)}`, right, yPos - 5); ctx.restore();
      }}]
    }));

    const bySev = countBy(data, 10);
    dashCharts.push(new Chart(document.getElementById('kChartSeveridad'), {
      type: 'doughnut',
      data: { labels: bySev.map(s => s[0]), datasets: [{ data: bySev.map(s => s[1]), backgroundColor: ['#1bb888','#e7a224','#3f7fbf','#da5563','#6d5bb8'] }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { padding: 12, usePointStyle: true, font: { size: 11 } } } } }
    }));

    const monthCounts = MONTHS.map(m => data.filter(r => r[2] === m).length);
    dashCharts.push(new Chart(document.getElementById('kChartMensual'), {
      type: 'bar',
      data: { labels: MONTH_SHORT, datasets: [{ label: 'Eventos', data: monthCounts, backgroundColor: monthCounts.map(c => c >= 10 ? '#da5563' : c >= 6 ? '#e7a224' : '#2057b8'), borderRadius: 4 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    }));

    const byParte = countBy(data, 12).slice(0, 8);
    dashCharts.push(new Chart(document.getElementById('kChartParteCuerpo'), {
      type: 'bar',
      data: { labels: byParte.map(p => p[0]), datasets: [{ label: 'Eventos', data: byParte.map(p => p[1]), backgroundColor: '#3f7fbf', borderRadius: 4 }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    }));

    const byMec = countBy(data, 13);
    dashCharts.push(new Chart(document.getElementById('kChartMecanismo'), {
      type: 'bar',
      data: { labels: byMec.map(m => m[0].length > 35 ? m[0].substring(0, 35) + '…' : m[0]), datasets: [{ label: 'Eventos', data: byMec.map(m => m[1]), backgroundColor: '#1bb888', borderRadius: 4 }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    }));

    const byLugar = countBy(data, 14);
    dashCharts.push(new Chart(document.getElementById('kChartLugar'), {
      type: 'bar',
      data: { labels: byLugar.map(l => l[0]), datasets: [{ label: 'Eventos', data: byLugar.map(l => l[1]), backgroundColor: '#6d5bb8', borderRadius: 4 }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    }));

    const years = [...new Set(data.map(r => r[0]))].sort();
    dashCharts.push(new Chart(document.getElementById('kChartTipoAnio'), {
      type: 'bar',
      data: { labels: years, datasets: [
        { label: 'Deportivo', data: years.map(y => data.filter(r => r[0] === y && r[8] === 'Deportivo').length), backgroundColor: '#e08a2e', borderRadius: 4 },
        { label: 'Propios del trabajo', data: years.map(y => data.filter(r => r[0] === y && r[8] === 'Propios del trabajo').length), backgroundColor: '#2057b8', borderRadius: 4 },
      ]},
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, font: { size: 11 } } } }, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { stepSize: 1 } } } }
    }));

    const byLesion = countBy(data, 16).filter(l => l[0] !== 'Sin Definir');
    dashCharts.push(new Chart(document.getElementById('kChartTipoLesion'), {
      type: 'doughnut',
      data: { labels: byLesion.map(l => l[0]), datasets: [{ data: byLesion.map(l => l[1]), backgroundColor: CHART_COLORS.slice(0, byLesion.length) }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { padding: 10, usePointStyle: true, font: { size: 10 } } } } }
    }));

  }

  function renderTop5(data) {
    const total = data.length || 1;
    const byMec = countBy(data, 13).slice(0, 5);
    const byLug = countBy(data, 14).slice(0, 5);
    const tableHtml = items => `<table class="kair-s323-top5-table">
      <thead><tr><th>#</th><th>Concepto</th><th>Cant.</th><th>%</th></tr></thead>
      <tbody>${items.map((it, i) => {
        const pct = ((it[1] / total) * 100).toFixed(1);
        return `<tr><td style="font-weight:600;">${i + 1}</td><td>${escHtml(it[0])}</td><td><strong>${it[1]}</strong></td>
          <td class="kair-s323-pct-cell"><div style="display:flex;align-items:center;gap:8px;">
            <div class="kair-s323-progress-bar-wrap" style="flex:1;"><div class="kair-s323-progress-bar" style="width:${pct}%;"></div></div>
            <span style="font-size:0.78rem;color:var(--k-text-muted);min-width:38px;">${pct}%</span>
          </div></td></tr>`;
      }).join('')}</tbody></table>`;
    const m = document.getElementById('kTop5Mecanismos');
    const l = document.getElementById('kTop5Lugares');
    if (m) m.innerHTML = tableHtml(byMec);
    if (l) l.innerHTML = tableHtml(byLug);
  }

  function renderRecommendations(data) {
    const recs = [];
    const byMec = countBy(data, 13);
    if (byMec.length) {
      const top = byMec[0];
      recs.push(`<strong>Control de "${top[0]}":</strong> Este mecanismo representa el ${(top[1] / data.length * 100).toFixed(0)}% de los eventos (${top[1]} casos). Se recomienda implementar barreras de control específicas, señalización visible y capacitaciones enfocadas en la prevención. Realizar inspecciones periódicas en las áreas donde se presenta con mayor frecuencia.`);
    }
    const byParte = countBy(data, 12);
    if (byParte.length) {
      const top = byParte[0];
      const p = top[0].toLowerCase();
      let ppe = 'elementos de protección personal específicos para la zona afectada';
      if (p.includes('mano')) ppe = 'guantes de protección adecuados al tipo de labor, evitar el uso de herramientas defectuosas';
      else if (p.includes('pie')) ppe = 'calzado de seguridad con puntera reforzada, mantener pisos limpios y secos';
      else if (p.includes('cabeza')) ppe = 'casco de seguridad en zonas de riesgo de caída de objetos, verificar estabilidad de estanterías';
      else if (p.includes('ojo')) ppe = 'gafas de seguridad para tareas de limpieza y manipulación de químicos';
      else if (p.includes('inferior') || p.includes('miembro')) ppe = 'protección para extremidades inferiores, ejercicios de calentamiento antes de actividades deportivas';
      recs.push(`<strong>Protección de "${top[0]}":</strong> Con ${top[1]} casos (${(top[1] / data.length * 100).toFixed(0)}%), se recomienda suministrar y exigir el uso de ${ppe}. Realizar charlas de autocuidado enfocadas en esta parte del cuerpo.`);
    }
    const topMonths = countBy(data, 2).slice(0, 3).map(m => m[0]);
    if (topMonths.length >= 2) recs.push(`<strong>Patrón estacional:</strong> Los meses de ${topMonths.join(', ')} concentran la mayor cantidad de eventos. Se recomienda intensificar las campañas de prevención durante estos periodos, reforzando la supervisión y la dotación de EPP.`);
    const byLugar = countBy(data, 14);
    if (byLugar.length) {
      const top = byLugar[0];
      recs.push(`<strong>Mejora de infraestructura en "${top[0]}":</strong> Con ${top[1]} eventos (${(top[1] / data.length * 100).toFixed(0)}%), es crítico realizar una evaluación de condiciones de seguridad. Mejorar iluminación, señalización y superficies de tránsito.`);
    }
    const depCount = data.filter(r => r[8] === 'Deportivo').length;
    if (depCount >= 3) recs.push(`<strong>Eventos deportivos (${depCount} casos):</strong> Implementar protocolo de calentamiento obligatorio. Evaluar pólizas adicionales para actividades recreativas y considerar la regulación de prácticas de alto contacto.`);
    const stairCount = data.filter(r => r[14] === 'Escaleras').length;
    if (stairCount >= 3) recs.push(`<strong>Seguridad en escaleras (${stairCount} casos):</strong> Instalar antiadherentes en peldaños, mejorar iluminación, colocar pasamanos en ambos lados y señalizar visiblemente el riesgo.`);
    if (!recs.length) recs.push('No hay suficientes datos para generar recomendaciones específicas.');
    const el = document.getElementById('kRecsList');
    if (el) el.innerHTML = recs.map(r => `<li>${r}</li>`).join('');
  }

  function renderDashboard() {
    const df = getDashFilters();
    const periodText = document.getElementById('kPeriodText');
    if (periodText) periodText.textContent = `${df.desde} – ${df.hasta}`;
    const filtered = filterData(df);
    renderKPIs(filtered, df);
    renderSGSST(filtered, df);
    renderAlerts(filtered);
    renderCharts(filtered);
    renderTop5(filtered);
    renderRecommendations(filtered);
  }

  /* ==========================================================
     📦 1230 — ARL COLMENA: conectar y bajar el Excel de accidentes
     El botón vive acá (3.2.3) porque es donde el owner lee la información del
     Excel. El puente (main/arl-colmena-bridge.js) hace el login en una
     ventana real; este módulo solo pasa lo que el owner escribió y relee la
     tabla cuando el archivo cae en la carpeta del 3.2.3.
     ========================================================== */
  const arlEstado = { estado: 'cerrado', cargando: false, exportarAlConectar: false };

  function arlApi() {
    return (typeof window !== 'undefined' && window.electronAPI) ? window.electronAPI : null;
  }

  /**
   * 📦 1231 — Dónde quedó el Excel. El owner no lo encontraba porque la UI
   * solo mostraba el nombre del archivo: ahora se muestra la ruta completa y
   * hay un botón para abrir la carpeta.
   */
  function pintarFuente() {
    const fuente = document.getElementById('kFuenteArchivo');
    const abrir = document.getElementById('kFuenteAbrirBtn');
    const archivo = moduleState.archivo || '';
    const ruta = moduleState.rutaArchivo || '';
    if (fuente) {
      fuente.textContent = archivo ? ('Fuente: ' + archivo) : '';
      fuente.title = ruta || (archivo ? 'El archivo que se está leyendo' : '');
    }
    if (abrir) {
      if (ruta) {
        abrir.hidden = false;
        abrir.setAttribute('aria-label', 'Abrir la carpeta donde está ' + archivo);
      } else {
        abrir.hidden = true;
      }
    }
  }

  /** La carpeta de una ruta (sin el nombre del archivo). */
  function carpetaDe(ruta) {
    if (!ruta) return '';
    const m = String(ruta).replace(/\\/g, '/').match(/^(.*)\/[^/]*$/);
    return m ? m[1] : '';
  }

  /**
   * 📦 1231 — El aviso emergente: aparece SOLO cuando hay algo que avisar
   * (la descarga quedó, o no se pudo exportar). No es una sección fija.
   */
  function mostrarAvisoArl(titulo, detalle, carpeta, esError) {
    const panel = document.getElementById('arlAvisoPanel');
    const t = document.getElementById('arlAvisoTitulo');
    const d = document.getElementById('arlAvisoDetalle');
    const abrir = document.getElementById('arlAvisoAbrir');
    if (!panel) return;
    if (t) t.textContent = titulo || '';
    if (d) {
      d.textContent = detalle || '';
      d.title = detalle || '';
    }
    if (abrir) {
      if (carpeta) {
        abrir.hidden = false;
        abrir.onclick = function () { abrirCarpeta(carpeta); };
      } else {
        abrir.hidden = true;
      }
    }
    panel.classList.toggle('is-error', !!esError);
    panel.classList.add('is-open');
  }

  function cerrarAvisoArl() {
    const panel = document.getElementById('arlAvisoPanel');
    if (panel) panel.classList.remove('is-open');
  }

  /** Abre la carpeta donde quedó el Excel (en el explorador de Windows). */
  async function abrirCarpeta(carpeta) {
    const api = arlApi();
    if (!api || !api.openPath || !carpeta) return;
    try {
      await api.openPath(carpeta);
    } catch (e) {
      console.error('[3.2.3][ARL] No se pudo abrir la carpeta:', e);
    }
  }

  /**
   * 📦 1231 — La app hace sola lo que el owner hacía a mano: abre el reporte
   * de la ARL, busca y exporta el Excel. La carpeta de destino se prepara
   * ANTES (así el archivo no se va al Descargas de Windows, que es donde
   * nadie lo encuentra después).
   */
  async function exportarArl() {
    const api = arlApi();
    const btn = document.getElementById('arlExportBtn');
    const texto = document.getElementById('arlExportBtnText');
    if (!api || !api.arlExportar) return;
    if (btn) btn.disabled = true;
    if (texto) texto.textContent = 'Descargando...';
    try {
      const carpeta = await prepararDestinoArl();
      // 📦1233: la empresa, para que el bridge elija el contrato del portal.
      const res = await api.arlExportar({ empresa: moduleState.companyName });
      if (res && res.success && res.data) {
        const ruta = res.data.ruta || '';
        // 📦1240: si el aviso de estado YA leyo este archivo, el aviso que
        // queda es el de la lectura ('Excel leido y tabla actualizada'): el
        // 'Excel descargado' no lo pisa.
        const yaLeido = ruta && moduleState.ultimaRutaLeida === ruta &&
          (Date.now() - moduleState.ultimaLecturaTs) < 5000;
        if (!yaLeido) {
          mostrarAvisoArl(
            'Excel descargado',
            ruta || (res.data.nombre || ''),
            res.data.carpeta || carpetaDe(ruta) || carpeta || '',
            false
          );
        }
        // 📦1238: la ruta exacta del Excel recien descargado (si vino).
        await cargarDatosEmpresa(ruta);
      } else {
        const err = (res && res.error) || {};
        if (err.code === 'CONECTATE_PRIMERO') {
          // 📦 1232: cuando termine el ingreso, la descarga sigue SOLA.
          arlEstado.exportarAlConectar = true;
          mostrarAvisoArl('Conectate con la ARL', 'Cuando entres, la app sigue sola: busca el reporte y baja el Excel.', '', true);
          openArlModal();
        } else if (err.code === 'EXPORT_MANUAL') {
          mostrarAvisoArl('Hacé clic en el botón de Excel', 'La ventana de la ARL quedó lista. El archivo se guarda solo en la carpeta del 3.2.3.', carpeta || '', true);
        } else {
          mostrarAvisoArl('No se pudo descargar el Excel', (err && err.message) || 'Revisá la ventana de la ARL.', '', true);
        }
      }
    } catch (e) {
      console.error('[3.2.3][ARL] Error exportando:', e);
      mostrarAvisoArl('No se pudo descargar el Excel', (e && e.message) || 'Revisá la ventana de la ARL.', '', true);
    } finally {
      if (btn) btn.disabled = false;
      if (texto) texto.textContent = 'Descargar Excel de la ARL';
    }
  }

  function setupArlModal() {
    const connectBtn = document.getElementById('arlConnectBtn');
    const overlay = document.getElementById('arlModal');   // el fondo ES el backdrop
    const closeBtn = document.getElementById('arlModalClose');
    const cancelBtn = document.getElementById('arlModalCancel');
    const submitBtn = document.getElementById('arlModalSubmit');
    const userInput = document.getElementById('arlUserInput');
    const passInput = document.getElementById('arlPassInput');
    const rememberInput = document.getElementById('arlRememberInput');

    if (connectBtn) connectBtn.addEventListener('click', openArlModal);
    if (closeBtn) closeBtn.addEventListener('click', closeArlModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeArlModal);
    // Solo cierra si el clic fue en el FONDO. El backdrop es el contenedor
    // del modal: un clic dentro (escribir el usuario, por ejemplo) tambien
    // sube hasta aca y el modal se cerraba solo.
    if (overlay) overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeArlModal();
    });
    if (submitBtn) submitBtn.addEventListener('click', submitArl);
    if (userInput) userInput.addEventListener('input', updateArlSubmitState);
    if (passInput) passInput.addEventListener('input', updateArlSubmitState);
    if (rememberInput) rememberInput.addEventListener('change', updateArlSubmitState);
    // 📦 1231: la descarga del Excel (la app la hace sola).
    const exportBtn = document.getElementById('arlExportBtn');
    if (exportBtn) exportBtn.addEventListener('click', exportarArl);
    const avisoCerrar = document.getElementById('arlAvisoCerrar');
    if (avisoCerrar) avisoCerrar.addEventListener('click', cerrarAvisoArl);
    const fuenteAbrir = document.getElementById('kFuenteAbrirBtn');
    if (fuenteAbrir) fuenteAbrir.addEventListener('click', function () {
      const carpeta = carpetaDe(moduleState.rutaArchivo);
      if (carpeta) abrirCarpeta(carpeta);
    });

    // Enter en el campo dispara el mismo Conectar.
    const form = document.getElementById('arlForm');
    if (form) form.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      submitArl();
    });
  }

  function updateArlSubmitState() {
    const submitBtn = document.getElementById('arlModalSubmit');
    const userInput = document.getElementById('arlUserInput');
    const passInput = document.getElementById('arlPassInput');
    if (!submitBtn) return;
    const listo = !!(userInput && userInput.value.trim() && passInput && passInput.value);
    submitBtn.disabled = !listo || arlEstado.cargando;
  }

  async function openArlModal() {
    const modal = document.getElementById('arlModal');
    const hint = document.getElementById('arlModalHint');
    const userInput = document.getElementById('arlUserInput');
    const passInput = document.getElementById('arlPassInput');
    const rememberInput = document.getElementById('arlRememberInput');
    if (!modal) return;
    modal.style.display = 'flex';
    if (passInput) passInput.value = '';
    if (hint) hint.textContent = '';
    // 📦1237: si las credenciales quedaron guardadas, se recuerdan los DOS
    // campos (usuario y clave) para que el modal no las vuelva a pedir.
    try {
      const api = arlApi();
      const st = api ? await api.arlCredencialesEstado() : null;
      if (st && st.success && st.data && st.data.guardadas) {
        if (st.data.usuario && userInput) userInput.value = st.data.usuario;
        if (st.data.clave && passInput) passInput.value = st.data.clave;
        if (rememberInput && (st.data.usuario || st.data.clave)) rememberInput.checked = true;
      }
    } catch (e) { /* sin credenciales guardadas: se escriben las dos */ }
    updateArlSubmitState();
    setTimeout(function () { if (userInput) userInput.focus(); }, 50);
  }

  function closeArlModal() {
    const modal = document.getElementById('arlModal');
    if (modal) modal.style.display = 'none';
    const passInput = document.getElementById('arlPassInput');
    if (passInput) passInput.value = '';
  }

  /**
   * 📦 1230 — La carpeta del 3.2.3 donde tiene que caer el Excel que baja
   * del portal (no en el Descargas de Windows).
   */
  async function prepararDestinoArl() {
    const api = arlApi();
    if (!api || !api.registroEstadisticoCarpeta || !api.arlPrepararDescarga) return null;
    const res = await api.registroEstadisticoCarpeta(moduleState.companyName);
    if (!res || !res.success || !res.data || !res.data.subcarpetaArl) return null;
    await api.arlPrepararDescarga({ carpeta: res.data.subcarpetaArl, etiqueta: 'excel-accidentes-arl' });
    return res.data.subcarpetaArl;
  }

  async function submitArl() {
    const userInput = document.getElementById('arlUserInput');
    const passInput = document.getElementById('arlPassInput');
    const rememberInput = document.getElementById('arlRememberInput');
    const hint = document.getElementById('arlModalHint');
    const api = arlApi();
    if (!userInput || !passInput || !api) return;
    const usuario = userInput.value.trim();
    const clave = passInput.value;
    if (!usuario || !clave) return;
    const recordar = rememberInput ? rememberInput.checked : true;

    arlEstado.cargando = true;
    updateArlSubmitState();
    if (hint) hint.textContent = 'Conectando con la ARL...';

    try {
      // El Excel tiene que caer en la carpeta del 3.2.3 (no en el Descargas).
      const carpeta = await prepararDestinoArl();
      if (!carpeta && hint) {
        hint.textContent = 'No se encontró la carpeta 3.2.3: el Excel se guardará en la carpeta de la ARL.';
      }
      const res = await api.arlConectar({ usuario: usuario, clave: clave, recordar: recordar });
      if (res && res.success) {
        const mensaje = (res.data && res.data.mensaje) || 'Conectado con la ARL.';
        if (hint) hint.textContent = mensaje;
        await refrescarEstadoArl();
        // 📦1234: el owner entro. El modal promete que "el Excel de accidentes
        // queda en la carpeta 3.2.3 / ARL Colmena", asi que la descarga sigue
        // sola haya llegado por el boton de conectar o por el de descargar.
        // (Antes, si el owner presionaba "Conectar con la ARL", el flujo
        // terminaba en el ingreso y la app se quedaba en la pantalla del
        // contrato, sin una sola linea de export en el log.)
        arlEstado.exportarAlConectar = false;
        setTimeout(closeArlModal, 300);
        setTimeout(function () { exportarArl(); }, 700);
      } else {
        const err = (res && res.error && res.error.message) || 'No se pudo conectar con la ARL.';
        if (hint) hint.textContent = err;
      }
    } catch (e) {
      console.error('[3.2.3][ARL] Error en submitArl:', e);
      if (hint) hint.textContent = 'No se pudo conectar con la ARL.';
    } finally {
      arlEstado.cargando = false;
      updateArlSubmitState();
    }
  }

  /** Pinta el estado de la conexión (la ventana de la ARL puede seguir abierta). */
  async function refrescarEstadoArl() {
    const api = arlApi();
    if (!api || !api.arlEstado) return;
    try {
      const res = await api.arlEstado();
      if (!res || !res.success) return;
      pintarEstadoArl(res.data && res.data.estado);
    } catch (e) { /* sin estado: el chip se queda quieto */ }
  }

  function pintarEstadoArl(estado) {
    arlEstado.estado = estado || 'cerrado';
    const status = document.getElementById('arlStatus');
    if (!status) return;
    if (arlEstado.estado === 'conectado') status.textContent = 'Conectado con la ARL';
    else if (arlEstado.estado === 'manual') status.textContent = 'Completá el ingreso en la ventana de la ARL';
    else if (arlEstado.estado === 'connecting') status.textContent = 'Conectando...';
    else status.textContent = '';
  }

  /**
   * 📦 1230 — Cuando el Excel del portal cae en la carpeta del 3.2.3, la
   * tabla se relee sola (el archivo nuevo es el que hay que ver).
   */
  function escucharEstadoArl() {
    const api = arlApi();
    if (!api || !api.onArlEstadoCambio) return;
    // Una sola escucha: si el modulo se vuelve a abrir, la vieja se retira.
    if (window.__kairS323ArlUnsubscribe) {
      try { window.__kairS323ArlUnsubscribe(); } catch (e) { /* la vieja ya no esta */ }
      window.__kairS323ArlUnsubscribe = null;
    }
    window.__kairS323ArlUnsubscribe = api.onArlEstadoCambio(function (info) {
      if (!info) return;
      pintarEstadoArl(info.estado);
      if (info.descarga) {
        console.log('[3.2.3][ARL] Excel descargado:', info.descarga.nombre);
        // 📦 1231: el aviso dice el nombre y la ruta (lo que el owner no encontraba).
        mostrarAvisoArl(
          'Excel descargado',
          info.descarga.ruta || info.descarga.nombre || '',
          carpetaDe(info.descarga.ruta),
          false
        );
        // 📦1238: el archivo recien bajado es el que se lee (ruta exacta).
        cargarDatosEmpresa(info.descarga.ruta || null);
      }
    });
  }

  /* ==========================================================
     TAB SWITCHING
     ========================================================== */
  function bindTabs() {
    document.querySelectorAll('.kair-s323-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.kair-s323-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.kair-s323-panel').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        if (tab.dataset.tab === 'datos') {
          document.getElementById('panelDatos').classList.add('active');
        } else {
          document.getElementById('panelTablero').classList.add('active');
          if (DATA.length) setTimeout(renderDashboard, 50);
        }
      });
    });
  }

  /* ==========================================================
     INIT
     ========================================================== */
  function init() {
    // Una sola escucha de resize por módulo: si el script se vuelve a ejecutar al
    // reabrir la pantalla, el handler de la carga anterior se retira (su estado
    // (tState) es viejo y pisaría el render nuevo).
    window.__kairS323Sesion = _sesion;
    if (window.__kairS323Resize) window.removeEventListener('resize', window.__kairS323Resize);
    window.__kairS323Resize = alRedimensionar;
    window.addEventListener('resize', window.__kairS323Resize);

    bindTableEvents();
    bindDashEvents();
    bindTabs();
    bindModal();
    setupArlModal();
    escucharEstadoArl();
    refrescarEstadoArl();

    const backBtn = document.getElementById('kBtnBack');
    if (backBtn) backBtn.addEventListener('click', () => {
      window.parent.postMessage({ type: 'back-to-module-request' }, '*');
    });

    const refreshBtn = document.getElementById('kBtnRefresh');
    if (refreshBtn) refreshBtn.addEventListener('click', () => {
      tState.search = '';
      tState.filters = { anio: '', severidad: '', evento: '', ciudad: '' };
      tState.page = 1;
      const si = document.getElementById('kSearchInput');
      if (si) si.value = '';
      cargarDatosEmpresa();
    });

    const csvBtn = document.getElementById('kBtnExportCsv');
    if (csvBtn) csvBtn.addEventListener('click', exportCsv);

    const printBtn = document.getElementById('kBtnPrintDash');
    if (printBtn) printBtn.addEventListener('click', () => window.print());

    const sampleBtn = document.getElementById('kBtnLoadSample');
    if (sampleBtn) sampleBtn.addEventListener('click', () => {
      DATA = SAMPLE_DATA.slice();
      moduleState.isEmpty = false;
      moduleState.usingSampleData = true;
      const empty = document.getElementById('kEmptyState');
      const content = document.getElementById('kDataContent');
      if (empty) empty.style.display = 'none';
      if (content) content.style.display = 'block';
      populateTableFilters();
      renderTable();
      updateTabBadges();
      populateDashFilters();
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeModal();
      if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
        const tablero = document.getElementById('panelTablero');
        if (tablero && tablero.classList.contains('active')) {
          e.preventDefault();
          window.print();
        }
      }
    });

    sincronizarPageSize();   // la primera pintura ya sale con el tamaño correcto
    cargarDatosEmpresa();
    consultarVentanaMaximizada(); // en pantallas chicas maximizadas manda el estado real de la ventana
  }

  init();

  /* ==========================================================
     API PÚBLICA (para coordinación con gestion-salud-home.js)
     ========================================================== */
  window.kairRegistroEstadistico = {
    refresh: cargarDatosEmpresa,
    getCount: () => DATA.length,
    getCompany: () => moduleState.companyName,
    isUsingSampleData: () => moduleState.usingSampleData,
    isEmpty: () => moduleState.isEmpty,
  };

})();
