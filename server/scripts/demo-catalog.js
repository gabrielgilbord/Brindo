/* Brindo · catálogo y datos de demostración.
   TODOS LOS PROFESIONALES, OPINIONES Y CIFRAS DE ESTE ARCHIVO SON FICTICIOS.
   En producción este módulo se sustituye por consultas a Supabase (ver /supabase/schema.sql). */
window.BR = window.BR || {};
{
const CATS = [
  {k:'musica', n:'Música y entretenimiento', s:'DJs, grupos, orquestas, cantantes', bg:'#1E1433'},
  {k:'animacion', n:'Animación y espectáculos', s:'Magos, payasos, humoristas, baile', bg:'#FFD84D'},
  {k:'foto', n:'Fotografía y vídeo', s:'Fotógrafos, vídeo, fotomatón', bg:'#FF4D3A'},
  {k:'catering', n:'Catering y hostelería', s:'Catering, food trucks, barras', bg:'#FFB0A4'},
  {k:'decoracion', n:'Decoración', s:'Flores, ambientación, mobiliario', bg:'#C9EBD5'},
  {k:'tecnica', n:'Producción técnica', s:'Sonido, luces, escenarios, pantallas', bg:'#140D24'},
  {k:'alquiler', n:'Alquileres y actividades', s:'Carpas, hinchables, mobiliario', bg:'#9ED8FF'},
  {k:'otros', n:'Organización y personal', s:'Wedding planners, azafatas, staff', bg:'#E4DBFF'}
];
const EVENTS = ['Boda','Cumpleaños','Comunión','Bautizo','Despedida','Fiesta privada','Evento de empresa','Fiestas populares','Hotel o turismo','Discoteca o sala'];
const PROVS = ['Gran Canaria','Tenerife','Lanzarote','Fuerteventura','La Palma','La Gomera','El Hierro'];
const FEATS = ['Equipo de sonido incluido','Factura con IGIC','Desplazamiento en la isla incluido','Seguro de responsabilidad civil','Montaje incluido','Personal propio'];

const S = (name,price,desc)=>({name,price,desc});
const G='Gran Canaria';
const P = [
 {id:'dj-tabaiba',n:'DJ Tabaiba',c:'musica',sub:'DJ',city:'Las Palmas de Gran Canaria',prov:G,isl:['Fuerteventura'],supl:180,r:4.9,rv:86,from:380,u:'',resp:'Responde en 1 h',ver:1,ev:['Boda','Cumpleaños','Evento de empresa','Fiesta privada','Discoteca o sala'],f:[0,1,2,3],
  about:'Pincho bodas, fiestas de empresa y salas desde 2015. De los clásicos de verbena al reguetón y la música de aquí cuando toca. Llevo sonido, luces y micro para los discursos.',
  sv:[S('Fiesta 4 h','380 €','Sonido para 150 personas, luces de pista y micro inalámbrico'),S('Boda completa','790 €','Ceremonia, cóctel y fiesta hasta 5 h · reunión previa para la música'),S('Sesión en sala','250 €','3 h con el equipo de la sala')]},
 {id:'orquesta-alisio-mayor',n:'Orquesta Alisio Mayor',c:'musica',sub:'Orquesta de verbena',city:'Telde',prov:G,isl:['Tenerife','Fuerteventura','Lanzarote'],supl:600,r:4.8,rv:57,from:2200,u:'',resp:'Responde en 4 h',ver:1,ev:['Fiestas populares','Boda','Evento de empresa'],f:[0,1,4,5],
  about:'Ocho músicos y dos voces. Verbena, salsa, merengue, pop y lo que pida la plaza. Escenario y técnica propios.',
  sv:[S('Pase de baile 2 h','2.200 €','Formación reducida de 6 músicos'),S('Verbena completa','4.200 €','Dos pases, escenario y técnica'),S('Boda','2.900 €','Cóctel acústico + baile')]},
 {id:'mareaviva',n:'Mareaviva',c:'musica',sub:'Grupo de versiones',city:'Arucas',prov:G,isl:['Tenerife'],supl:300,r:4.7,rv:44,from:950,u:'',resp:'Responde en 3 h',ver:1,ev:['Boda','Fiesta privada','Evento de empresa','Hotel o turismo'],f:[0,1],
  about:'Cuarteto de pop y rock en castellano e inglés. Tres horas de canciones que todo el mundo canta, con set acústico para el cóctel.',
  sv:[S('Concierto 2 h','950 €','Cuarteto con técnica para 200 personas'),S('Boda 3 h','1.250 €','Acústico en cóctel + eléctrico en fiesta')]},
 {id:'duo-salitre',n:'Dúo Salitre',c:'musica',sub:'Música para ceremonias',city:'Santa Brígida',prov:G,isl:[],supl:0,r:5.0,rv:29,from:260,u:'',resp:'Responde en 2 h',ver:1,ev:['Boda','Comunión','Bautizo','Hotel o turismo'],f:[1,2],
  about:'Voz y guitarra para ceremonias civiles y religiosas, cócteles y cenas en hoteles.',
  sv:[S('Ceremonia','260 €','Cinco piezas a elegir'),S('Ceremonia + cóctel','480 €','Hasta 2 h de música')]},
 {id:'timple-y-son',n:'Timple & Son',c:'musica',sub:'Grupo canario',city:'Gáldar',prov:G,isl:['Tenerife','Lanzarote'],supl:250,r:4.9,rv:22,from:480,u:'',resp:'Responde en 3 h',ver:1,ev:['Boda','Fiestas populares','Evento de empresa','Hotel o turismo'],f:[0,1],
  about:'Trío de timple, guitarra y voz. Folclore canario y versiones para bodas, hoteles y romerías.',
  sv:[S('Actuación 90 min','480 €','Trío con sonido propio'),S('Boda','720 €','Ceremonia + cóctel')]},
 {id:'ochentera-show',n:'Ochentera Show',c:'musica',sub:'Tributo a los 80',city:'Las Palmas de Gran Canaria',prov:G,isl:['Tenerife','Lanzarote','Fuerteventura'],supl:700,r:4.8,rv:38,from:1600,u:'',resp:'Responde en 6 h',ver:0,ev:['Evento de empresa','Fiestas populares','Fiesta privada','Hotel o turismo'],f:[0,4],
  about:'Dos horas de movida y pop internacional de los 80. Vestuario, visuales y mucha laca.',
  sv:[S('Show 2 h','1.600 €','Banda de 5 + visuales')]},
 {id:'mago-tirma',n:'Mago Tirma',c:'animacion',sub:'Mago',city:'Santa Lucía de Tirajana',prov:G,isl:['Fuerteventura'],supl:120,r:4.9,rv:140,from:200,u:'',resp:'Responde en 1 h',ver:1,ev:['Cumpleaños','Comunión','Boda','Evento de empresa','Hotel o turismo'],f:[1,2,3],
  about:'Magia de cerca entre mesas y espectáculo de escenario para peques, cenas de empresa y hoteles.',
  sv:[S('Show infantil 1 h','200 €','Hasta 40 niños'),S('Magia de cerca 2 h','340 €','Entre mesas en cóctel')]},
 {id:'chiribita-animacion',n:'Chiribita Animación',c:'animacion',sub:'Animación infantil',city:'Telde',prov:G,isl:[],supl:0,r:4.8,rv:91,from:150,u:'',resp:'Responde en 2 h',ver:1,ev:['Cumpleaños','Comunión','Bautizo','Fiestas populares'],f:[2,3,5],
  about:'Juegos, pintacaras, globoflexia y mini disco. Monitores titulados en tiempo libre.',
  sv:[S('Fiesta 2 h · 1 monitor','150 €','Hasta 15 niños'),S('Comunión 3 h · 2 monitores','270 €','Con mini disco')]},
 {id:'luz-de-bruma',n:'Luz de Bruma',c:'foto',sub:'Fotografía de bodas y eventos',city:'Las Palmas de Gran Canaria',prov:G,isl:['Tenerife','Lanzarote','Fuerteventura','La Palma'],supl:200,r:4.9,rv:63,from:850,u:'',resp:'Responde en 5 h',ver:1,ev:['Boda','Comunión','Bautizo','Evento de empresa'],f:[1,2],
  about:'Fotografía documental: momentos reales, nada de posados eternos. Entrega en 6 semanas en galería online.',
  sv:[S('Reportaje comunión','320 €','2 h · 150 fotos editadas'),S('Boda media jornada','850 €','Ceremonia y cóctel'),S('Boda completa','1.450 €','De preparativos al baile')]},
 {id:'flash-co-fotomaton',n:'Flash & Co',c:'foto',sub:'Fotomatón',city:'Las Palmas de Gran Canaria',prov:G,isl:[],supl:0,r:4.6,rv:118,from:290,u:'',resp:'Responde en 2 h',ver:1,ev:['Boda','Cumpleaños','Evento de empresa','Despedida','Discoteca o sala'],f:[2,4],
  about:'Fotomatón con impresión ilimitada, atrezo y galería digital con tu marca o vuestras iniciales.',
  sv:[S('3 h de fotomatón','290 €','Impresión ilimitada'),S('Plataforma 360°','450 €','Vídeos a cámara lenta')]},
 {id:'faro-films',n:'Faro Films',c:'foto',sub:'Vídeo de eventos',city:'Agüimes',prov:G,isl:['Tenerife','Fuerteventura'],supl:250,r:4.8,rv:35,from:1100,u:'',resp:'Responde en 1 día',ver:0,ev:['Boda','Evento de empresa','Fiestas populares'],f:[1],
  about:'Películas de boda y vídeo corporativo con dron y sonido directo. Teaser en una semana.',
  sv:[S('Vídeo resumen','1.100 €','Película de 8 min'),S('Película + dron','1.550 €','Incluye teaser')]},
 {id:'alacena-canaria',n:'La Alacena Canaria',c:'catering',sub:'Catering',city:'Santa Brígida',prov:G,isl:[],supl:0,r:4.7,rv:72,from:32,u:'/persona',resp:'Responde en 4 h',ver:1,ev:['Boda','Comunión','Evento de empresa'],f:[1,4,5],
  about:'Cocina canaria de temporada con camareros propios. Menús cerrados o cóctel largo.',
  sv:[S('Cóctel largo','32 €/persona','12 piezas + bebida'),S('Menú boda','72 €/persona','Cóctel, menú y barra 2 h')]},
 {id:'brasa-rodante',n:'Brasa Rodante',c:'catering',sub:'Food truck',city:'San Bartolomé de Tirajana',prov:G,isl:[],supl:0,r:4.6,rv:51,from:11,u:'/persona',resp:'Responde en 2 h',ver:1,ev:['Boda','Fiesta privada','Evento de empresa','Fiestas populares'],f:[1,2],
  about:'Hamburguesas a la brasa y bocadillos para recena, fiestas de empresa y verbenas. Mínimo 60 raciones.',
  sv:[S('Recena','11 €/persona','Mínimo 60')]},
 {id:'coctel-club',n:'Cóctel Club',c:'catering',sub:'Barra móvil',city:'Las Palmas de Gran Canaria',prov:G,isl:['Fuerteventura'],supl:220,r:4.8,rv:40,from:550,u:'',resp:'Responde en 3 h',ver:1,ev:['Boda','Despedida','Evento de empresa','Hotel o turismo'],f:[1,4,5],
  about:'Barra de coctelería con dos bartenders, carta personalizada y cristalería.',
  sv:[S('Barra 3 h','550 €','Hasta 100 personas'),S('Barra libre 5 h','1.150 €','Con carta de autor')]},
 {id:'floristeria-brote',n:'Brote',c:'decoracion',sub:'Floristería',city:'Teror',prov:G,isl:[],supl:0,r:4.9,rv:33,from:280,u:'',resp:'Responde en 5 h',ver:1,ev:['Boda','Comunión','Bautizo'],f:[1,2,4],
  about:'Flor de temporada y de cercanía. Ramos, centros, arcos de ceremonia.',
  sv:[S('Ramo de novia','110 €','Flor de temporada'),S('Ceremonia','280 €','Arco + 10 centros')]},
 {id:'ambienta-decor',n:'Ambienta Decor',c:'decoracion',sub:'Decoración y mobiliario',city:'Ingenio',prov:G,isl:[],supl:0,r:4.7,rv:24,from:420,u:'',resp:'Responde en 1 día',ver:0,ev:['Cumpleaños','Comunión','Evento de empresa','Fiesta privada'],f:[2,4],
  about:'Photocalls, mesas dulces, mobiliario y ambientación temática con material propio.',
  sv:[S('Mesa dulce','420 €','Montaje y recogida'),S('Ambientación completa','1.000 €','Photocall, mobiliario y luz')]},
 {id:'sonoluz',n:'Sonoluz Producciones',c:'tecnica',sub:'Sonido, luces y escenarios',city:'Agüimes',prov:G,isl:['Tenerife','Lanzarote','Fuerteventura','La Palma','La Gomera','El Hierro'],supl:900,r:4.8,rv:55,from:480,u:'',resp:'Responde en 3 h',ver:1,ev:['Fiestas populares','Evento de empresa','Boda','Hotel o turismo','Discoteca o sala'],f:[0,1,3,4,5],
  about:'Técnica para fiestas, conciertos, conferencias y bodas: sonido, pantallas LED, escenarios y estructuras.',
  sv:[S('Sonido conferencia','480 €','Hasta 300 personas'),S('Escenario + luces para verbena','2.100 €','Escenario 8x6 m con técnicos'),S('Pantalla LED','650 €','Por día, montaje incluido')]},
 {id:'hinchables-saltarin',n:'Saltarín',c:'alquiler',sub:'Castillos hinchables',city:'Santa Lucía de Tirajana',prov:G,isl:[],supl:0,r:4.7,rv:104,from:130,u:'',resp:'Responde en 1 h',ver:1,ev:['Cumpleaños','Comunión','Fiestas populares'],f:[2,3,4],
  about:'Castillos homologados, montaje y monitor opcional. Seguro incluido.',
  sv:[S('Castillo 4 h','130 €','Montaje incluido'),S('Castillo + monitor','195 €','4 h')]},
 {id:'carpas-cumbre',n:'Carpas Cumbre',c:'alquiler',sub:'Carpas y mobiliario',city:'Telde',prov:G,isl:['Fuerteventura'],supl:400,r:4.6,rv:27,from:350,u:'',resp:'Responde en 4 h',ver:1,ev:['Boda','Fiestas populares','Evento de empresa'],f:[2,3,4,5],
  about:'Carpas, sillas, mesas y tarimas para fiestas de barrio, bodas en finca y eventos de empresa.',
  sv:[S('Carpa 6x12 m','350 €','Montaje y desmontaje'),S('Pack 100 invitados','890 €','Carpa, mesas y sillas')]},
 {id:'irene-sol-planner',n:'Irene Sol',c:'otros',sub:'Wedding planner',city:'Las Palmas de Gran Canaria',prov:G,isl:['Tenerife','Lanzarote','Fuerteventura','La Palma'],supl:0,r:5.0,rv:19,from:1300,u:'',resp:'Responde en 1 día',ver:1,ev:['Boda'],f:[1],
  about:'Organización integral o coordinación del día. Bodas locales y bodas de destino en las islas.',
  sv:[S('Coordinación del día','1.300 €','Desde 2 meses antes'),S('Organización integral','3.900 €','Todo el proceso')]},
 {id:'staff-atlantico',n:'Staff Atlántico',c:'otros',sub:'Azafatas, camareros y montaje',city:'Las Palmas de Gran Canaria',prov:G,isl:['Tenerife'],supl:0,r:4.6,rv:17,from:17,u:'/hora',resp:'Responde en 3 h',ver:1,ev:['Evento de empresa','Boda','Fiestas populares','Hotel o turismo'],f:[1,5],
  about:'Azafatas, camareros y personal de montaje con uniforme y coordinador.',
  sv:[S('Azafata/o','17 €/hora','Mínimo 4 h'),S('Camarero/a','19 €/hora','Mínimo 5 h')]}
];
const NAMES=['Marta G.','Javier R.','Ainhoa L.','Carmen P.','Rubén S.','Lucía M.','Pablo T.','Nerea F.'];
const TXT=['Puntual, cercano y la pista no se vació en toda la noche.','Todo lo que prometió y más. Los invitados aún nos preguntan por él.','Muy profesionales desde el primer mensaje. Repetiríamos sin dudar.','Se adaptaron a un cambio de horario de última hora sin problema.','Calidad altísima y precio justo.'];
P.forEach((p,i)=>{p.i=i;p.reviews=[0,1,2].map(j=>({who:NAMES[(i+j*3)%8],t:TXT[(i+j)%5],m:['oct 2026','sep 2026','jun 2026'][j],r:j==2&&p.r<4.8?4:5}));p.gal=6});

/* Ocupación determinista (demo): ~1 de cada 5 días ocupado. */
const FREE=new Set(['mareaviva|2027-05-15','orquesta-alisio-mayor|2027-05-15','dj-tabaiba|2027-05-15','timple-y-son|2027-05-15','chiribita-animacion|2027-02-20','hinchables-saltarin|2027-02-20','orquesta-alisio-mayor|2027-06-20','sonoluz|2027-06-20','timple-y-son|2027-06-20','carpas-cumbre|2027-06-20']);
const busy=(p,iso)=>{if(FREE.has(p.id+'|'+iso))return false;const d=new Date(iso+'T12:00:00');if(isNaN(d))return false;const doy=Math.floor((d-new Date(d.getFullYear(),0,0))/864e5);return ((doy*7+p.i*13)%5)===0};

BR.cover=p=>p.isl.length?`${p.prov} y ${p.isl.length>=5?'resto de islas':p.isl.join(', ')}`:`Solo ${p.prov}`;
BR.CATS=CATS;BR.EVENTS=EVENTS;BR.PROVS=PROVS;BR.FEATS=FEATS;BR.PROS=P;BR.busy=busy;
BR.pro=id=>P.find(p=>p.id===id);BR.cat=k=>CATS.find(c=>c.k===k);

/* Estado inicial de demostración: un cliente con dos eventos y un profesional (DJ Tabaiba) con solicitudes. */
BR.seed=()=>({
 v:2,ui:3,favs:['mareaviva','luz-de-bruma','mago-tirma'],
 events:[
  {id:'ev-boda-brigida',title:'Boda de Marta y Luis',type:'Boda',date:'2027-05-15',prov:'Gran Canaria',city:'Santa Brígida',guests:120,cats:['musica'],budget:1200,hours:3,desc:'Busco un grupo de música para la boda: unas tres horas de actuación entre cóctel y baile.',prefs:['Factura con IGIC'],created:'2026-11-28',status:'Recibiendo propuestas'},
  {id:'ev-sanjuan-barrio',title:'Fiestas de San Juan del barrio',type:'Fiestas populares',date:'2027-06-20',prov:'Gran Canaria',city:'Telde',guests:800,cats:['musica','tecnica','alquiler'],budget:6000,hours:5,desc:'Comisión de fiestas. Verbena del sábado: orquesta, escenario con sonido y luces, y carpa para la zona de mesas.',prefs:['Factura con IGIC','Seguro de responsabilidad civil'],created:'2026-12-01',status:'Recibiendo propuestas'},
  {id:'ev-cumple-leo',title:'Cumpleaños de Leo (6 años)',type:'Cumpleaños',date:'2027-02-20',prov:'Gran Canaria',city:'Telde',guests:25,cats:['animacion','alquiler'],budget:350,hours:3,desc:'Fiesta en el jardín de casa. Animación y un castillo hinchable.',prefs:[],created:'2026-12-02',status:'Recibiendo propuestas'}],
 props:[
  {id:'pr1',ev:'ev-boda-brigida',pro:'mareaviva',svc:'Boda 3 h: acústico en cóctel + eléctrico en fiesta',price:1150,inc:['Cuarteto en directo','Técnica de sonido para 150 personas','Set acústico en el cóctel','Reunión previa para el repertorio'],av:'Disponible el 15 may',cond:'Señal del 30 % · cancelación gratuita hasta 60 días antes',st:'nueva',sent:'2026-11-29'},
  {id:'pr2',ev:'ev-boda-brigida',pro:'timple-y-son',svc:'Ceremonia y cóctel con folclore y versiones',price:720,inc:['Trío de timple, guitarra y voz','Sonido propio','Repertorio a medida'],av:'Disponible el 15 may',cond:'Señal del 25 % · cancelación gratuita hasta 45 días antes',st:'nueva',sent:'2026-11-30'},
  {id:'pr3',ev:'ev-boda-brigida',pro:'dj-tabaiba',svc:'DJ + saxofonista en directo 5 h',price:890,inc:['DJ y saxo en directo','Sonido y luces de pista','Micro para discursos','Playlist consensuada'],av:'Disponible el 15 may',cond:'Señal del 25 % · cancelación gratuita hasta 45 días antes',st:'preseleccionada',sent:'2026-11-29'},
  {id:'pr4',ev:'ev-boda-brigida',pro:'orquesta-alisio-mayor',svc:'Formación reducida 2 h + cóctel',price:1400,inc:['6 músicos y 2 voces','Escenario y luces'],av:'Disponible el 15 may',cond:'Señal del 40 % · devolución del 50 % hasta 30 días antes',st:'nueva',sent:'2026-12-01'},
  {id:'pr7',ev:'ev-sanjuan-barrio',pro:'orquesta-alisio-mayor',svc:'Verbena completa: dos pases',price:3900,inc:['8 músicos y 2 voces','Repertorio de verbena','Técnica de escenario propia'],av:'Disponible el 20 jun',cond:'Contrato y factura con IGIC · pago a 30 días',st:'nueva',sent:'2026-12-02'},
  {id:'pr8',ev:'ev-sanjuan-barrio',pro:'sonoluz',svc:'Escenario 8x6 m con sonido y luces',price:2100,inc:['Escenario y estructuras','Sonido line array','Iluminación de escenario','2 técnicos'],av:'Disponible el 20 jun',cond:'Seguro de RC incluido · señal del 30 %',st:'nueva',sent:'2026-12-03'},
  {id:'pr9',ev:'ev-sanjuan-barrio',pro:'carpas-cumbre',svc:'Carpa 6x12 m + 30 mesas',price:690,inc:['Carpa con montaje','30 mesas y 200 sillas','Recogida al día siguiente'],av:'Disponible el 20 jun',cond:'Señal del 30 %',st:'nueva',sent:'2026-12-03'},
  {id:'pr5',ev:'ev-cumple-leo',pro:'chiribita-animacion',svc:'Fiesta 3 h con 2 monitores',price:240,inc:['Juegos y pintacaras','Globoflexia','Mini disco'],av:'Disponible el 20 feb',cond:'Pago el día del evento',st:'nueva',sent:'2026-12-03'},
  {id:'pr6',ev:'ev-cumple-leo',pro:'hinchables-saltarin',svc:'Castillo 4 h con montaje',price:130,inc:['Castillo homologado','Montaje y recogida','Seguro'],av:'Disponible el 20 feb',cond:'Señal de 30 €',st:'nueva',sent:'2026-12-03'}],
 bookings:[],
 past:[{pro:'luz-de-bruma',what:'Reportaje de la comunión de Sara',date:'2026-05-09',price:320,rated:5},{pro:'mago-tirma',what:'Cumpleaños de Leo (5 años)',date:'2026-02-21',price:200,rated:5}],
 threads:{'mareaviva':[{f:'pro',t:'¡Hola! Os dejo la propuesta para el 15 de mayo. Si queréis, os paso un vídeo del set acústico.',d:'29 nov'},{f:'me',t:'Genial, ¿podéis tocar alguna canción de aquí en la entrada?',d:'30 nov'},{f:'pro',t:'Claro, tenemos un par de versiones en acústico que quedan preciosas en la entrada.',d:'30 nov'}],
  'dj-tabaiba':[{f:'pro',t:'Encantado de ayudaros con la boda. ¿Tenéis ya el horario de la finca?',d:'29 nov'}]},
 me:{pro:'dj-tabaiba',name:'DJ Tabaiba',about:'',blocked:['2027-01-16','2027-01-23'],
  inbox:[{id:'rq1',who:'Andrea C.',type:'Boda',date:'2027-06-12',city:'Santa Brígida',guests:180,budget:900,cats:['musica'],desc:'DJ para cóctel y baile, 5 h. Ceremonia civil en una finca.',st:'nueva'},
         {id:'rq2',who:'Empresa de distribución (cena de Navidad)',type:'Evento de empresa',date:'2027-01-29',city:'Las Palmas de Gran Canaria',guests:90,budget:600,cats:['musica'],desc:'Cena de empresa con música de fondo y 2 h de fiesta.',st:'nueva'},
         {id:'rq3',who:'Sergio P.',type:'Cumpleaños',date:'2027-03-06',city:'Telde',guests:60,budget:400,cats:['musica'],desc:'40 cumpleaños en un local, 4 h.',st:'respondida'}],
  sent:[{id:'sq1',to:'Marta y Luis',ev:'Boda · 15 may 2027',price:890,st:'Preseleccionada'},{id:'sq2',to:'Sergio P.',ev:'Cumpleaños · 6 mar 2027',price:420,st:'Pendiente'},{id:'sq3',to:'Hotel del sur (demo)',ev:'Gala · 12 dic 2026',price:600,st:'Aceptada'}],
  bookings:[{who:'Hotel del sur (demo)',what:'Gala de Navidad',date:'2026-12-12',price:600,st:'Añadida a mano'},{who:'Elena y Marcos',what:'Boda',date:'2027-04-24',price:790,st:'Añadida a mano'}]}
});
}
