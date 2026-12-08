-- Datos de referencia (todos los entornos): islas, 88 municipios de Canarias, categorías, planes, promociones y borradores legales.
insert into islands(slug,name,sort) values ('gran-canaria','Gran Canaria',1);
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'agaete','Agaete');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'aguimes','Agüimes');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'artenara','Artenara');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'arucas','Arucas');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'firgas','Firgas');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'galdar','Gáldar');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'ingenio','Ingenio');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'la-aldea-de-san-nicolas','La Aldea de San Nicolás');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'las-palmas-de-gran-canaria','Las Palmas de Gran Canaria');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'mogan','Mogán');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'moya','Moya');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'san-bartolome-de-tirajana','San Bartolomé de Tirajana');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'santa-brigida','Santa Brígida');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'santa-lucia-de-tirajana','Santa Lucía de Tirajana');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'santa-maria-de-guia-de-gran-canaria','Santa María de Guía de Gran Canaria');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'tejeda','Tejeda');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'telde','Telde');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'teror','Teror');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'valleseco','Valleseco');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'valsequillo-de-gran-canaria','Valsequillo de Gran Canaria');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='gran-canaria'),'vega-de-san-mateo','Vega de San Mateo');
insert into islands(slug,name,sort) values ('tenerife','Tenerife',2);
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'adeje','Adeje');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'arafo','Arafo');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'arico','Arico');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'arona','Arona');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'buenavista-del-norte','Buenavista del Norte');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'candelaria','Candelaria');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'el-rosario','El Rosario');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'el-sauzal','El Sauzal');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'el-tanque','El Tanque');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'fasnia','Fasnia');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'garachico','Garachico');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'granadilla-de-abona','Granadilla de Abona');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'guia-de-isora','Guía de Isora');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'guimar','Güímar');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'icod-de-los-vinos','Icod de los Vinos');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'la-guancha','La Guancha');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'la-matanza-de-acentejo','La Matanza de Acentejo');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'la-orotava','La Orotava');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'la-victoria-de-acentejo','La Victoria de Acentejo');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'los-realejos','Los Realejos');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'los-silos','Los Silos');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'puerto-de-la-cruz','Puerto de la Cruz');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'san-cristobal-de-la-laguna','San Cristóbal de La Laguna');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'san-juan-de-la-rambla','San Juan de la Rambla');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'san-miguel-de-abona','San Miguel de Abona');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'santa-cruz-de-tenerife','Santa Cruz de Tenerife');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'santa-ursula','Santa Úrsula');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'santiago-del-teide','Santiago del Teide');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'tacoronte','Tacoronte');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'tegueste','Tegueste');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='tenerife'),'vilaflor-de-chasna','Vilaflor de Chasna');
insert into islands(slug,name,sort) values ('lanzarote','Lanzarote',3);
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='lanzarote'),'arrecife','Arrecife');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='lanzarote'),'haria','Haría');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='lanzarote'),'san-bartolome','San Bartolomé');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='lanzarote'),'teguise','Teguise');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='lanzarote'),'tias','Tías');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='lanzarote'),'tinajo','Tinajo');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='lanzarote'),'yaiza','Yaiza');
insert into islands(slug,name,sort) values ('fuerteventura','Fuerteventura',4);
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='fuerteventura'),'antigua','Antigua');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='fuerteventura'),'betancuria','Betancuria');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='fuerteventura'),'la-oliva','La Oliva');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='fuerteventura'),'pajara','Pájara');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='fuerteventura'),'puerto-del-rosario','Puerto del Rosario');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='fuerteventura'),'tuineje','Tuineje');
insert into islands(slug,name,sort) values ('la-palma','La Palma',5);
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'barlovento','Barlovento');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'brena-alta','Breña Alta');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'brena-baja','Breña Baja');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'el-paso','El Paso');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'fuencaliente-de-la-palma','Fuencaliente de La Palma');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'garafia','Garafía');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'los-llanos-de-aridane','Los Llanos de Aridane');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'puntagorda','Puntagorda');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'puntallana','Puntallana');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'san-andres-y-sauces','San Andrés y Sauces');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'santa-cruz-de-la-palma','Santa Cruz de La Palma');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'tazacorte','Tazacorte');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'tijarafe','Tijarafe');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-palma'),'villa-de-mazo','Villa de Mazo');
insert into islands(slug,name,sort) values ('la-gomera','La Gomera',6);
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-gomera'),'agulo','Agulo');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-gomera'),'alajero','Alajeró');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-gomera'),'hermigua','Hermigua');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-gomera'),'san-sebastian-de-la-gomera','San Sebastián de La Gomera');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-gomera'),'valle-gran-rey','Valle Gran Rey');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='la-gomera'),'vallehermoso','Vallehermoso');
insert into islands(slug,name,sort) values ('el-hierro','El Hierro',7);
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='el-hierro'),'el-pinar-de-el-hierro','El Pinar de El Hierro');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='el-hierro'),'frontera','Frontera');
insert into municipalities(island_id,slug,name) values ((select id from islands where slug='el-hierro'),'valverde','Valverde');
insert into categories(slug,name,sort) values ('grupos-orquestas','Grupos y orquestas',1);
insert into categories(slug,name,sort,parent_id) values ('grupos-orquestas-orquesta-de-verbena','Orquesta de verbena',1,(select id from categories where slug='grupos-orquestas'));
insert into categories(slug,name,sort,parent_id) values ('grupos-orquestas-grupo-de-versiones','Grupo de versiones',2,(select id from categories where slug='grupos-orquestas'));
insert into categories(slug,name,sort,parent_id) values ('grupos-orquestas-musica-canaria-y-folclore','Música canaria y folclore',3,(select id from categories where slug='grupos-orquestas'));
insert into categories(slug,name,sort,parent_id) values ('grupos-orquestas-banda-de-metales','Banda de metales',4,(select id from categories where slug='grupos-orquestas'));
insert into categories(slug,name,sort) values ('djs-musica','DJs y música',2);
insert into categories(slug,name,sort,parent_id) values ('djs-musica-dj','DJ',1,(select id from categories where slug='djs-musica'));
insert into categories(slug,name,sort,parent_id) values ('djs-musica-musica-para-ceremonias','Música para ceremonias',2,(select id from categories where slug='djs-musica'));
insert into categories(slug,name,sort,parent_id) values ('djs-musica-musicos-solistas','Músicos solistas',3,(select id from categories where slug='djs-musica'));
insert into categories(slug,name,sort) values ('fotografia-video','Fotografía y vídeo',3);
insert into categories(slug,name,sort,parent_id) values ('fotografia-video-fotografia','Fotografía',1,(select id from categories where slug='fotografia-video'));
insert into categories(slug,name,sort,parent_id) values ('fotografia-video-video','Vídeo',2,(select id from categories where slug='fotografia-video'));
insert into categories(slug,name,sort,parent_id) values ('fotografia-video-fotomaton','Fotomatón',3,(select id from categories where slug='fotografia-video'));
insert into categories(slug,name,sort,parent_id) values ('fotografia-video-dron','Dron',4,(select id from categories where slug='fotografia-video'));
insert into categories(slug,name,sort) values ('animacion-espectaculos','Animación y espectáculos',4);
insert into categories(slug,name,sort,parent_id) values ('animacion-espectaculos-animacion-infantil','Animación infantil',1,(select id from categories where slug='animacion-espectaculos'));
insert into categories(slug,name,sort,parent_id) values ('animacion-espectaculos-magia','Magia',2,(select id from categories where slug='animacion-espectaculos'));
insert into categories(slug,name,sort,parent_id) values ('animacion-espectaculos-espectaculos-de-fuego-y-circo','Espectáculos de fuego y circo',3,(select id from categories where slug='animacion-espectaculos'));
insert into categories(slug,name,sort,parent_id) values ('animacion-espectaculos-humoristas','Humoristas',4,(select id from categories where slug='animacion-espectaculos'));
insert into categories(slug,name,sort,parent_id) values ('animacion-espectaculos-castillos-hinchables','Castillos hinchables',5,(select id from categories where slug='animacion-espectaculos'));
insert into categories(slug,name,sort) values ('catering','Catering',5);
insert into categories(slug,name,sort,parent_id) values ('catering-catering-completo','Catering completo',1,(select id from categories where slug='catering'));
insert into categories(slug,name,sort,parent_id) values ('catering-food-truck','Food truck',2,(select id from categories where slug='catering'));
insert into categories(slug,name,sort,parent_id) values ('catering-barra-libre-y-cocteleria','Barra libre y coctelería',3,(select id from categories where slug='catering'));
insert into categories(slug,name,sort,parent_id) values ('catering-reposteria','Repostería',4,(select id from categories where slug='catering'));
insert into categories(slug,name,sort) values ('decoracion','Decoración',6);
insert into categories(slug,name,sort,parent_id) values ('decoracion-floristeria','Floristería',1,(select id from categories where slug='decoracion'));
insert into categories(slug,name,sort,parent_id) values ('decoracion-decoracion-de-eventos','Decoración de eventos',2,(select id from categories where slug='decoracion'));
insert into categories(slug,name,sort,parent_id) values ('decoracion-iluminacion-decorativa','Iluminación decorativa',3,(select id from categories where slug='decoracion'));
insert into categories(slug,name,sort) values ('sonido-iluminacion','Sonido e iluminación',7);
insert into categories(slug,name,sort,parent_id) values ('sonido-iluminacion-equipos-de-sonido','Equipos de sonido',1,(select id from categories where slug='sonido-iluminacion'));
insert into categories(slug,name,sort,parent_id) values ('sonido-iluminacion-iluminacion','Iluminación',2,(select id from categories where slug='sonido-iluminacion'));
insert into categories(slug,name,sort,parent_id) values ('sonido-iluminacion-tecnicos','Técnicos',3,(select id from categories where slug='sonido-iluminacion'));
insert into categories(slug,name,sort) values ('escenarios-produccion','Escenarios y producción técnica',8);
insert into categories(slug,name,sort,parent_id) values ('escenarios-produccion-escenarios','Escenarios',1,(select id from categories where slug='escenarios-produccion'));
insert into categories(slug,name,sort,parent_id) values ('escenarios-produccion-pantallas-y-video','Pantallas y vídeo',2,(select id from categories where slug='escenarios-produccion'));
insert into categories(slug,name,sort,parent_id) values ('escenarios-produccion-produccion-tecnica','Producción técnica',3,(select id from categories where slug='escenarios-produccion'));
insert into categories(slug,name,sort) values ('alquiler-material','Alquiler de material',9);
insert into categories(slug,name,sort,parent_id) values ('alquiler-material-carpas','Carpas',1,(select id from categories where slug='alquiler-material'));
insert into categories(slug,name,sort,parent_id) values ('alquiler-material-mobiliario','Mobiliario',2,(select id from categories where slug='alquiler-material'));
insert into categories(slug,name,sort,parent_id) values ('alquiler-material-generadores','Generadores',3,(select id from categories where slug='alquiler-material'));
insert into categories(slug,name,sort,parent_id) values ('alquiler-material-banos-portatiles','Baños portátiles',4,(select id from categories where slug='alquiler-material'));
insert into categories(slug,name,sort) values ('otros-servicios','Otros servicios para eventos',10);
insert into categories(slug,name,sort,parent_id) values ('otros-servicios-organizacion-y-wedding-planner','Organización y wedding planner',1,(select id from categories where slug='otros-servicios'));
insert into categories(slug,name,sort,parent_id) values ('otros-servicios-personal-y-azafatas','Personal y azafatas',2,(select id from categories where slug='otros-servicios'));
insert into categories(slug,name,sort,parent_id) values ('otros-servicios-seguridad','Seguridad',3,(select id from categories where slug='otros-servicios'));
insert into categories(slug,name,sort,parent_id) values ('otros-servicios-transporte','Transporte',4,(select id from categories where slug='otros-servicios'));
insert into plans(code,audience,name,price_cents,interval,features,sort) values
('pro_free','professional','Perfil gratuito',0,'month','["Perfil público con fotos, vídeos y servicios","Solicitudes de tu categoría e isla","Propuestas, mensajes y calendario"]',1),
('pro','professional','Plan Pro',1900,'month','["Todo lo del perfil gratuito","Perfil destacado en su categoría e isla","Documentación verificada","Estadísticas del perfil"]',2),
('organizer','organizer','Plan Organizador',3900,'month','["Varios eventos y solicitudes a la vez","Colaboradores autorizados en la cuenta","Resumen de gasto registrado por evento"]',1);
insert into promotions(code,name,description,kind,config,active) values
('FUNDADORES30','Profesionales fundadores','Primeros 30 profesionales: perfil y Plan Pro gratis durante 12 meses; sin comisión durante los 6 primeros meses desde que se active el pago (si se aprueba); insignia de fundador y prioridad configurable en su categoría.','founder','{"limit":30,"pro_free_months":12,"commission_free_months":6}',true);
insert into content_pages(slug,title,body,status,needs_legal_review) values ('aviso-legal','Aviso legal','BORRADOR PENDIENTE DE REVISIÓN JURÍDICA.

Titular del sitio: [RAZÓN SOCIAL O NOMBRE DEL TITULAR], con NIF [NIF], domicilio en [DOMICILIO] y correo [CORREO DE CONTACTO]. [DATOS REGISTRALES, si es sociedad.]

Objeto: Brindo es una plataforma que pone en contacto a personas, empresas y organizadores con profesionales y proveedores de eventos. Brindo no presta los servicios contratados: cada profesional es responsable de los servicios que ofrece.

Propiedad intelectual: los contenidos propios del sitio pertenecen al titular. Los contenidos que suben los usuarios (fotos, textos, vídeos) son responsabilidad de quien los publica.

Responsabilidad: [A DEFINIR CON ASESORÍA JURÍDICA conforme a la Ley 34/2002 (LSSI-CE).]

Legislación aplicable: española. [Jurisdicción a definir.]','draft',true);
insert into content_pages(slug,title,body,status,needs_legal_review) values ('privacidad','Política de privacidad','BORRADOR PENDIENTE DE REVISIÓN JURÍDICA (RGPD y LOPDGDD).

Responsable: [RAZÓN SOCIAL], NIF [NIF], [DOMICILIO], [CORREO DE PRIVACIDAD].

Datos que tratamos: datos de cuenta (nombre, correo, teléfono), datos de perfil profesional o de empresa, eventos y solicitudes, propuestas, mensajes entre usuarios, reservas, opiniones y registros técnicos de seguridad (IP, accesos).

Finalidades y bases legales: prestar el servicio (ejecución de contrato), seguridad y prevención del fraude (interés legítimo), obligaciones legales y fiscales, y comunicaciones comerciales solo con consentimiento. [Revisar.]

Destinatarios: los datos necesarios se muestran a la otra parte de una solicitud o reserva. Encargados del tratamiento: [PROVEEDOR DE ALOJAMIENTO], [PROVEEDOR DE CORREO], [PROVEEDOR DE PAGOS cuando se active]. [Transferencias internacionales: revisar.]

Conservación: mientras la cuenta esté activa y después durante los plazos legales. [Concretar plazos.]

Derechos: acceso, rectificación, supresión, oposición, limitación y portabilidad. Desde tu cuenta puedes descargar tus datos y solicitar la baja. También puedes reclamar ante la AEPD (www.aepd.es).','draft',true);
insert into content_pages(slug,title,body,status,needs_legal_review) values ('cookies','Política de cookies','BORRADOR PENDIENTE DE REVISIÓN JURÍDICA.

Brindo usa únicamente cookies técnicas necesarias: la cookie de sesión «brindo_sid» (mantiene la sesión iniciada, httpOnly) mientras dure la sesión. No se usan cookies analíticas ni publicitarias.

Si en el futuro se añaden cookies no necesarias, se pedirá el consentimiento previo con un banner que permita aceptarlas o rechazarlas.','draft',true);
insert into content_pages(slug,title,body,status,needs_legal_review) values ('condiciones-uso','Condiciones de uso','BORRADOR PENDIENTE DE REVISIÓN JURÍDICA.

1. Registro: para publicar eventos, enviar propuestas o mensajes es necesario crear una cuenta con datos veraces. Cada persona es responsable de su contraseña.
2. Uso permitido: está prohibido publicar contenido falso, ofensivo o que infrinja derechos de terceros, y usar la plataforma para contactar con fines distintos a la contratación de servicios para eventos.
3. Papel de Brindo: Brindo facilita el contacto, la comparación de propuestas y la gestión de reservas. El contrato del servicio se celebra entre el cliente y el profesional.
4. Pagos: los pagos online no están activos. Mientras tanto, el pago se acuerda directamente entre las partes y Brindo no cobra ni custodia dinero.
5. Opiniones: solo pueden valorar quienes hayan completado una contratación. Brindo modera las opiniones.
6. Suspensión: Brindo puede suspender cuentas que incumplan estas condiciones.
[Limitación de responsabilidad, modificación de condiciones y legislación aplicable: a definir.]','draft',true);
insert into content_pages(slug,title,body,status,needs_legal_review) values ('condiciones-profesionales','Condiciones para profesionales','BORRADOR PENDIENTE DE REVISIÓN JURÍDICA.

1. Alta y validación: el perfil se publica tras la revisión del equipo de Brindo. Puede pedirse documentación (alta como autónomo o sociedad, seguro de responsabilidad civil cuando proceda).
2. Información veraz: precios orientativos, fotos y vídeos deben corresponder a servicios propios.
3. Propuestas: cada propuesta debe indicar precio, impuestos (IGIC cuando corresponda), qué incluye y qué no, desplazamiento, condiciones y política de cancelación.
4. Tarifas: perfil gratuito durante la validación. Plan Pro opcional (precio vigente en la web). Comisión sobre reservas privadas pagadas a través de la plataforma cuando el pago esté activado, con el porcentaje y el tope vigentes. Hoy no se cobra ninguna comisión.
5. Profesionales fundadores: condiciones publicadas en la promoción vigente.
6. Fiscalidad: cada profesional es responsable de facturar y declarar sus servicios.
[Revisar con asesoría.]','draft',true);
insert into content_pages(slug,title,body,status,needs_legal_review) values ('cancelaciones','Política de cancelaciones','BORRADOR PENDIENTE DE REVISIÓN JURÍDICA.

Cada propuesta incluye su propia política de cancelación, que el cliente acepta al solicitar la reserva. Mientras los pagos online no estén activos, las señales y devoluciones se gestionan directamente entre las partes según esa política.

Cualquiera de las partes puede cancelar una reserva desde su panel indicando el motivo. Si hay desacuerdo, se puede abrir una disputa y el equipo de Brindo mediará. [Definir plazos y criterios de mediación.]','draft',true);
insert into content_pages(slug,title,body,status,needs_legal_review) values ('reservas','Política de reservas','BORRADOR PENDIENTE DE REVISIÓN JURÍDICA.

Proceso: 1) el cliente elige una propuesta y solicita la reserva; 2) el profesional la acepta o la rechaza; 3) el cliente la confirma; 4) tras el evento se marca como completada y el cliente puede dejar una opinión.

Estados: pendiente, aceptada, rechazada, confirmada, cancelada, completada y en disputa.

Pagos: hoy la plataforma no cobra. La comisión de Brindo que se muestra es una estimación informativa hasta que se active el sistema de pagos.','draft',true);
