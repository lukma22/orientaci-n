-- Brújula · Instrumento RIASEC-36 (versión 1)
-- Datos iniciales del cuestionario. Desde aquí, la base de datos es la única fuente
-- de preguntas y opciones: se editan en la base, no en el código.

insert into public.instruments (code, version, name, description, is_active)
values (
  'riasec36', 1, 'RIASEC-36',
  'Cuadernillo RIASEC de 36 ítems, 6 por dimensión, escala Likert de 5 puntos.',
  true
);

insert into public.answer_options (instrument_id, value, label, position)
select i.id, o.value, o.label, o.position
from public.instruments i
cross join (values
  (1, 'Nada', 1),
  (2, 'Poco', 2),
  (3, 'Neutral / Me da igual', 3),
  (4, 'Bastante', 4),
  (5, 'Totalmente', 5)
) as o(value, label, position)
where i.code = 'riasec36' and i.version = 1;

insert into public.questions (instrument_id, position, key, dimension, text)
select i.id, q.position, q.key, q.dimension, q.text
from public.instruments i
cross join (values
  (1, 'riasec_01', 'R', '¿Qué tanto te motivaría desarmar, reparar y poner a punto aparatos electrónicos, motores o dispositivos tecnológicos usando herramientas y piezas de precisión?'),
  (2, 'riasec_02', 'I', '¿Te apasionaría investigar en un laboratorio los secretos de la biología, la genética o las células para ayudar a crear nuevos tratamientos y vacunas médicas?'),
  (3, 'riasec_03', 'A', '¿Qué tan atractivo te resultaría pintar cuadros, crear ilustraciones digitales o diseñar piezas visuales donde puedas plasmar con total libertad tu imaginación?'),
  (4, 'riasec_04', 'S', '¿Cuánta satisfacción te daría enseñar a otros, guiar talleres formativos y explicar temas complejos de forma sencilla para ayudar a jóvenes a aprender?'),
  (5, 'riasec_05', 'E', '¿Qué tanto te gustaría asumir el rol de líder, organizando las tareas de un equipo y tomando decisiones estratégicas para alcanzar una meta competitiva?'),
  (6, 'riasec_06', 'C', '¿Te agradaría llevar el control exacto de las cuentas, registrar ingresos y egresos de dinero y vigilar que los presupuestos cuadren con total precisión?'),
  (7, 'riasec_07', 'R', '¿Te entusiasmaría participar en la construcción de obras físicas, edificios o estructuras técnicas interpretando planos y materiales resistentes?'),
  (8, 'riasec_08', 'I', '¿Cuánto te interesaría realizar experimentos químicos para averiguar exactamente de qué están hechas las sustancias o inventar nuevos materiales?'),
  (9, 'riasec_09', 'A', '¿Te inspiraría la idea de escribir novelas, cuentos literarios, artículos de fondo o crear guiones originales para cine, series o podcasts?'),
  (10, 'riasec_10', 'S', '¿Te motivaría escuchar atentamente a personas que pasan por problemas familiares o emocionales para brindarles orientación cálida y apoyo personal?'),
  (11, 'riasec_11', 'E', '¿Sentirías entusiasmo al negociar acuerdos comerciales, presentar propuestas convincentes y convencer a clientes para cerrar ventas importantes?'),
  (12, 'riasec_12', 'C', '¿Qué tan interesante te resultaría organizar grandes volúmenes de datos en hojas de cálculo y bases informáticas para ordenar inventarios y suministros?'),
  (13, 'riasec_13', 'R', '¿Cuánto te llamaría la atención aprender a calibrar, maniobrar y operar maquinaria pesada, vehículos industriales o plantas de producción tecnificada?'),
  (14, 'riasec_14', 'I', '¿Te resultaría estimulante resolver acertijos matemáticos difíciles, deducir fórmulas cuantitativas y descubrir patrones numéricos complejos?'),
  (15, 'riasec_15', 'A', '¿Cuánto disfrutarías componer canciones, tocar instrumentos musicales, mezclar pistas sonoras o actuar en presentaciones musicales en vivo?'),
  (16, 'riasec_16', 'S', '¿Te llenaría de vocación cuidar la salud física de personas enfermas o dependientes, curando heridas y asistiéndolas en su recuperación médica diaria?'),
  (17, 'riasec_17', 'E', '¿Qué tanto te apasionaría la idea de fundar tu propia empresa o negocio, asumiendo riesgos calculados para lanzar un producto o servicio novedoso?'),
  (18, 'riasec_18', 'C', '¿Disfrutarías catalogar, archivar sistemáticamente y proteger expedientes confidenciales, contratos legales y documentos oficiales?'),
  (19, 'riasec_19', 'R', '¿Qué tan atractivo sería para ti trabajar al aire libre, cuidando bosques y cultivos agrícolas, protegiendo ecosistemas o velando por animales?'),
  (20, 'riasec_20', 'I', '¿Cuánto te fascinaría analizar el movimiento de las estrellas y planetas o examinar modelos de clima para comprender cómo funciona el cosmos?'),
  (21, 'riasec_21', 'A', '¿Te motivaría diseñar la imagen visual, marcas, logotipos, efectos visuales o interfaces digitales de aplicaciones y campañas creativas?'),
  (22, 'riasec_22', 'S', '¿Te entusiasmaría liderar o participar activamente en brigadas de voluntariado y proyectos de ayuda comunitaria para apoyar a familias en vulnerabilidad?'),
  (23, 'riasec_23', 'E', '¿Qué tanta seguridad y gusto sentirías al hablar en público ante auditorios grandes, defendiendo posturas en debates o actos de representación social?'),
  (24, 'riasec_24', 'C', '¿Te llamaría la atención revisar con lupa los procedimientos de una empresa para asegurar que se cumplan las leyes, normas y estándares de calidad?'),
  (25, 'riasec_25', 'R', '¿Disfrutarías instalar y cablear redes informáticas, paneles solares, conexiones eléctricas o sistemas de tuberías en edificios y talleres?'),
  (26, 'riasec_26', 'I', '¿Te resultaría intrigante investigar por qué las sociedades humanas evolucionan, analizando costumbres, hechos históricos y tendencias colectivas?'),
  (27, 'riasec_27', 'A', '¿Te emocionaría la posibilidad de subir a un escenario teatral para actuar, participar en grabaciones de cine o expresarte mediante el baile y la danza?'),
  (28, 'riasec_28', 'S', '¿Te motivaría actuar como mediador en conflictos entre compañeros o grupos, ayudándoles a dialogar con empatía y alcanzar acuerdos pacíficos?'),
  (29, 'riasec_29', 'E', '¿Qué tanto te atraería idear estrategias de publicidad en redes sociales y crear campañas de marketing ingeniosas para que una marca se vuelva muy popular?'),
  (30, 'riasec_30', 'C', '¿Te agradaría la tarea meticulosa de leer textos, contratos o informes para detectar y corregir errores de ortografía, datos erróneos o fallos de formato?'),
  (31, 'riasec_31', 'R', '¿Te gustaría formar parte de equipos en terreno dedicados al cuidado de reservas naturales, prevención de incendios o misiones de búsqueda y rescate?'),
  (32, 'riasec_32', 'I', '¿Cuánto disfrutarías formular preguntas científicas novedosas, comprobar hipótesis y redactar informes para explicar hallazgos a la comunidad?'),
  (33, 'riasec_33', 'A', '¿Te gustaría diseñar maquetas de espacios arquitectónicos, decorar ambientes interiores o diseñar prendas de vestir combinando estilo y comodidad?'),
  (34, 'riasec_34', 'S', '¿Qué tanta satisfacción te daría planificar talleres de desarrollo personal, dinámicas grupales y actividades para mejorar el clima de convivencia laboral?'),
  (35, 'riasec_35', 'E', '¿Te motivaría defender causas justas y representar formalmente a personas en disputas legales o litigios ante comités y tribunales?'),
  (36, 'riasec_36', 'C', '¿Te resultaría cómodo e interesante calcular sueldos, procesar facturas tributarias y administrar de forma ordenada los pagos de una institución?')
) as q(position, key, dimension, text)
where i.code = 'riasec36' and i.version = 1;
