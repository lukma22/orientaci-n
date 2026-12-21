# Changelog

Todos los cambios relevantes de Brújula se documentan en este archivo.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

## [Sin publicar] — 2026-12-20

**Autor:** JoseMiguelSanmartin1999
**Fecha:** 20 de diciembre de 2026

Despliegue en Railway, gestión de roles desde el panel, correo por la API de Brevo, reportes en PDF
y Excel, límite de intentos de inicio de sesión y pie de página.

### Añadido

#### Despliegue en Railway
- `railway.json`: compila con `npm run build`, arranca con `npx next start apps/web -H 0.0.0.0`
  (el script `start` escucha solo en `127.0.0.1`, inaccesible para Railway) y usa `/api/health`
  como healthcheck. El flujo local (`npm run dev`, `npm start`) no cambia.
- Instructivo de despliegue (documento aparte): requisitos, servicio, variables, migraciones,
  dominio, verificación y problemas frecuentes.

#### Roles desde el panel (`/admin/roles`)
- Quien se registra entra como participante; un administrador busca su cuenta y le da o le quita el
  rol de administrador, con confirmación en dos pasos.
- Muestra los últimos 10 cambios de rol (quién, a quién, cuándo).
- Migración `0006_admin_roles.sql`: tabla `role_changes` y funciones `admin_set_role` y
  `admin_list_accounts`. Las reglas se comprueban en la base, en la misma transacción que el
  cambio: quien cambia debe ser administrador, nadie cambia su propio rol, siempre queda al menos
  un administrador y una cuenta creada con `create-admin.mjs` (sin datos de participante) no puede
  pasar a participante.
- `GET /api/admin/accounts` y `PATCH /api/admin/accounts/[id]/role`. `adminRoute` entrega al
  handler el administrador verificado.

#### Reportes en PDF y Excel
- **Reporte de estadísticas** (`GET /api/admin/report?format=pdf|xlsx`): resumen general, perfil
  RIASEC por dimensión, códigos más frecuentes y análisis de las 36 preguntas. Botones en Resumen
  general, Perfil vocacional y Análisis de preguntas, con los filtros de etapa, provincia y cantón
  aplicados. El Excel trae una hoja por sección.
- **Participantes en PDF** desde Participantes → Exportar (solo modo operativo: el anonimizado
  tiene demasiadas columnas para una página).
- `backend/services/admin-pdf.ts`: tablas que continúan en varias páginas repitiendo la cabecera,
  texto partido en líneas, números con formato de Ecuador y numeración de páginas.
- `toXlsxBook()`: libros de Excel con varias hojas.

#### Inicio de sesión
- Botón **Mostrar/Ocultar** en el campo de contraseña (inicio de sesión y registro).
- **Máximo 3 intentos fallidos por correo**: tras cada fallo indica cuántos quedan; al tercero el
  correo queda bloqueado 10 minutos, aunque después se escriba la contraseña correcta. Los fallos
  se olvidan 15 minutos después del último. Aplica también a los administradores.
- Migración `0007_login_attempts.sql`: tabla `login_attempts` y funciones `login_attempt_*`. El
  intento se reserva antes de comprobar la contraseña, así que ni peticiones simultáneas superan el
  máximo; si Supabase no responde, el intento no cuenta.

#### Envío de correo por la API de Brevo
- Con `BREVO_API_KEY`, el perfil se envía por HTTPS (`api.brevo.com`) en lugar de SMTP. Railway
  bloquea los puertos SMTP (587 y 465) por debajo del plan Pro y el envío fallaba con `ETIMEDOUT`.
  Sin la clave se sigue usando SMTP (desarrollo local).
- El remitente sale de `MAIL_FROM` («Nombre <correo>») y debe estar verificado en Brevo.

#### Pie de página
- `components/SiteFooter.tsx` en inicio, registro, inicio de sesión, resultados y ficha de carrera
  (no durante el test ni en las pantallas de carga): marca, aviso de que es una orientación, fuente
  del test y del desempleo (ENEMDU, INEC) y referencia a la Ley Orgánica de Protección de Datos
  Personales, alineada con el consentimiento del registro.

### Cambiado
- La fuente del PDF se busca tanto en `apps/web` como en la raíz del repo
  (`backend/services/pdf-font.ts`), porque con `next start apps/web` el proceso arranca en la raíz.
- La tarjeta «Tiempo promedio del test» explica que solo se miden los tests hechos desde la
  actualización del 20 de diciembre: los anteriores no registraban el inicio.

### Corregido
- **El correo no se enviaba en producción:** primero por la ruta de la fuente del PDF y después por
  el bloqueo de SMTP en Railway (ver Brevo).
- **«Tiempo promedio del test» vacío:** no era un error de cálculo. Los tests existentes (11 y 12 de
  diciembre) son anteriores al registro del inicio, así que su duración era cero.

### Seguridad
- Revisión del JWT de sesión: solo HS256 (rechaza `alg: none`), firma comparada en tiempo
  constante, emisor, audiencia y caducidad absoluta validados, secreto de al menos 32 caracteres y
  cookies `httpOnly` y `Secure`. El rol no viaja en el token: se lee de la base en cada petición,
  así que un cambio de rol vale de inmediato. Un test lo comprueba.
- `BRUJULA_ADMIN_TOKEN` (ruta antigua `/api/admin/assessments`) se compara en tiempo constante.
- Límite de intentos de inicio de sesión (ver arriba). Consecuencia propia de la regla: quien
  conozca un correo puede bloquearlo 10 minutos con 3 intentos fallidos.

### Configuración necesaria
- Migraciones `0006` y `0007` (`node scripts/db-migrate.mjs`) **antes** de publicar el código: el
  nuevo inicio de sesión necesita la tabla `login_attempts`. Ya están aplicadas en producción.
- En Railway: `BREVO_API_KEY` y `MAIL_FROM` con un remitente verificado en Brevo. Las variables
  `SMTP_*` ya no hacen falta allí.

### Verificación
- Typecheck, 722 tests unitarios y build de producción correctos.
- Tests nuevos: reglas de cambio de rol, token administrativo, claims del JWT, envío por Brevo
  (cabeceras, remitente, PDF adjunto, rechazos), fuente del PDF desde las dos carpetas, límite de
  intentos (avisos, bloqueo, éxito, fallo de red) y reportes (hojas del Excel, PDF de varias
  páginas, PDF de participantes).
- PDF de muestra revisados visualmente con datos de prueba.
- Funciones de bloqueo probadas en la base de producción con un correo ficticio (permitido,
  permitido, bloqueo al tercero, rechazo de 10 minutos); el registro de prueba se borró.
- Sin probar en el navegador: la sección Roles, los botones de reporte, el bloqueo en la pantalla
  de inicio de sesión y el pie de página.

### Operaciones en la base de producción
- Se borraron todos los datos de participantes para entregar la base vacía: 2 cuentas (perfil y
  acceso de Supabase Auth), 2 tests, 72 respuestas, 8 recomendaciones y 2 cambios de rol. Se
  conservaron la cuenta de administrador y el catálogo (36 preguntas, 657 carreras).

## [Sin publicar] — 2026-12-13

**Autor:** JoseMiguelSanmartin1999
**Fecha:** 13 de diciembre de 2026

Panel de administración con rol propio, envío del perfil por correo con la imagen de Brújula y
tasa de desempleo por título o campo de estudio en todas las carreras.

### Añadido

#### Rol administrador y panel (`/admin`)
- Columna `users.role`: quien se registra es siempre `user`. Un `admin` solo se crea con
  `scripts/create-admin.mjs`; al iniciar sesión entra directo al panel.
- **Barra de navegación** con seis secciones, adaptada a móvil:
  - **Resumen general:** usuarios, evaluaciones por estado, tasa de finalización, duración del test,
    registros por día o semana y correos enviados, fallidos o pendientes, con reenvío.
  - **Perfil vocacional:** códigos RIASEC más comunes, promedio y distribución por dimensión y
    empates, con filtros combinables de etapa, provincia y cantón.
  - **Análisis de preguntas:** distribución de respuestas, correcciones y aviso de las preguntas en
    las que casi todos contestan igual.
  - **Participantes:** tabla con búsqueda y filtros, ficha de cada uno y exportación a Excel o CSV.
  - **Opiniones:** lo que se envía desde «Dejar mi opinión».
  - **Catálogo:** edición de preguntas (con historial), opciones y perfiles RIASEC de las carreras.
- **Exportación** operativa (con nombre y correo) o anonimizada (ID, etapa, ubicación, mes, 36
  respuestas y puntajes).
- `POST /api/assessments/start` registra el inicio del test, y el envío incluye cuándo se respondió y
  se corrigió cada pregunta. Antes no se guardaba: la duración y las correcciones salían en cero.
- Migración `0005_admin_panel.sql`: rol, estado del correo (`assessments.email_error`), vista
  `admin_participants` y funciones `admin_*`.

#### Envío del perfil por correo (SMTP)
- El participante recibe un resumen y su **PDF completo adjunto** al terminar el test. También
  puede pedirlo con **«Enviar por correo»** en el dashboard.
- **Diseño del correo:** mismos colores que el dashboard y el PDF, las 5 carreras con su familia y
  afinidad, y barras de los seis intereses. Se adapta a móvil, no usa imágenes e incluye versión
  en texto.
- `POST /api/assessments/me/email`: reenvía el perfil. Respuestas de error: 401 sin sesión, 409
  (`not_completed`) sin test, 429 si se repite antes de dos minutos y 503 si el correo no está
  configurado o falla.
- `backend/services/mail.service.ts`: genera el PDF en el servidor y lo envía con `nodemailer`
  (dependencia nueva, 10.6.6). La fecha de envío queda en `assessments.email_sent_at`.
- Contrato `EmailMyAssessmentResponse` y errores `TooManyRequestsError` y `MailUnavailableError`.

#### Desempleo por título en todas las carreras
- `lib/career-titles.ts` enlaza las **657 carreras** con el clasificador de títulos CNTP del INEC.
- Cada carrera muestra la estimación más específica que existe: título exacto (164 carreras),
  campo de estudio (485) o nivel de formación (8).
- El dashboard y la ficha avisan cuando la tasa no es la del título exacto; el PDF indica el
  alcance del dato (p. ej. «Campo específico»).

### Cambiado
- La ventana «Enviar por correo» ya no pide una dirección: muestra el correo de la cuenta y envía
  solo a ese.
- `employmentForCareer()` recibe la carrera completa en lugar de `slug` y `ciuo`.
- `next.config.mjs` incluye la fuente del PDF en las rutas de `/api/assessments`.
- Las pruebas de navegador se ejecutan sin SMTP para no enviar correos a las cuentas de prueba.
- Vitest incluye los tests de `apps/web/lib`. README y `.env.example` actualizados.

### Corregido
- **«Dejar mi opinión» no guardaba nada:** ahora se envía al servidor, asociada al test de la cuenta.
- **«Desempleo por título» salía vacío** en casi todas las carreras: solo Derecho y Comunicación
  estaban enlazadas a una tasa, aunque el archivo de la ENEMDU ya traía 170 estimaciones.
- Un fallo del correo no impide guardar el test ni ver los resultados.

### Seguridad
- Cada ruta del panel exige el rol `admin`, leído de la base en cada petición (401 sin sesión, 403
  para un participante). Un test comprueba que ninguna ruta nueva quede sin proteger.
- `POST /api/feedback` requiere sesión.
- Los textos que parecen fórmulas se neutralizan en el CSV.
- El servidor no acepta otro destinatario que el correo de la cuenta, para que Brújula no sirva
  para enviar spam.
- Conexión cifrada obligatoria con el servidor SMTP, salvo en la propia máquina.
- El nombre del participante se escapa en el HTML, y los registros de error no incluyen su correo.

### Configuración necesaria
- Aplicar la migración 0005 (`node scripts/db-migrate.mjs`) antes de publicar esta versión.
- Variables `SMTP_HOST`, `SMTP_PORT` (587 o 465), `SMTP_USER`, `SMTP_PASS` y `MAIL_FROM`, en
  `apps/web/.env.local` y en el hosting. Sin ellas la app funciona, pero no envía correos.

### Verificación
- Typecheck, 691 tests unitarios y build de producción correctos.
- Panel recorrido en Chrome (escritorio y móvil) con PostgreSQL local, las migraciones reales y 160
  participantes ficticios: permisos, filtros, reenvíos, exportaciones y ediciones.
- Tests nuevos del correo (PDF adjunto, rechazo del servidor, doble clic y espera entre envíos) y
  del desempleo (ninguna carrera del catálogo se queda sin tasa).
- Build de producción probado en Chrome con base de datos y SMTP simulados: envío del correo en
  escritorio y móvil; dashboard, ficha y PDF con las nuevas tasas.
- Envío real de prueba aceptado por el servidor SMTP configurado.

### Pendiente
- Revisar el correo en Gmail y Outlook, también en modo oscuro.
- Que un orientador revise los enlaces entre carrera y título (p. ej. Ciencia de Datos, Psicología
  Educativa y Biotecnología).
- El registro no confirma el correo: si se escribe mal, los resultados llegan a otra persona.
- Los perfiles RIASEC de las carreras se editan, pero el motor de recomendaciones aún no los usa.
- Reordenar o desactivar preguntas desde el panel: hoy se edita el texto y la dimensión.
- Ejecutar las pruebas de navegador (`npm run test:e2e`) con estos cambios.
- Revisión legal del texto de consentimiento.

---

## [Sin publicar] — 2026-12-10

**Autor:** JoseMiguelSanmartin1999
**Fecha:** 10 de diciembre de 2026

Cuentas de usuario con Supabase Auth (registro e inicio de sesión), preguntas y
respuestas servidas solo desde la base de datos y backend sin modo en memoria.

### Añadido

#### Recomendación de carreras según las respuestas (backend)
- Motor de afinidad en `@brujula/core` (`career-families.ts`, `career-matching.ts`) basado en la
  batería BIOVOC-18 (`docs/HERRAMIENTA_ORIENTACION_VOCACIONAL_15-18_ANOS.docx`): las 7 familias
  profesionales FP-01…FP-07, sus aptitudes clave (bloque 2) y entornos (bloque 3).
- Las **657 carreras** de `Carreras.xlsx` se clasifican por su profesión (113 profesiones → familia
  + código Holland), con excepciones por nombre cuando la profesión provisional no representa la
  carrera (p. ej. Ciencia de Datos → FP-01, como indica el cuadernillo).
- Afinidad 0–100 = intereses RIASEC 50 % + familias 25 % + aptitudes 15 % + entorno 10 %; los
  pesos se reparten entre los bloques que tenga el cuestionario (hoy solo RIASEC-36).
- Se recomiendan las **5 carreras más afines** con variedad (una por profesión, máximo 3 por
  familia). La ubicación del participante solo desempata (+2 cantón, +1 provincia).
- **Dashboard conectado:** «Tus 5 mejores opciones» con familia, % de afinidad y desempleo (por
  título o, si no hay estimación, por la ocupación CIUO). La ficha `/carreras/[slug]` explica por qué
  aparece la carrera y lista primero las universidades cercanas. Acepta cualquier carrera del catálogo.
- **PDF:** una página de perfil y una por carrera recomendada (6 páginas con 5 carreras); admite
  nombres largos.
- `POST /api/assessments` y `GET /api/assessments/me` devuelven `careers` con familia, afinidad,
  dimensiones compartidas, oferta de referencia e ingresos. `GET /api/careers` devuelve las
  carreras del test del participante con sesión. Contratos `CareerRecommendation` y `CareersResponse`.
- Tests: clasificación completa del catálogo, resultados distintos por perfil y servicio del backend.

#### Autenticación (Supabase Auth, correo + contraseña)
- Botones **«Iniciar sesión»** y **«Registrarse»** en la cabecera; con sesión, el nombre
  del participante y **«Cerrar sesión»**.
- Pantalla de **registro** (nombre, correo, contraseña de 8–72 caracteres, etapa, ubicación
  y consentimiento) y pantalla de **inicio de sesión**.
- Si el proyecto exige confirmar el correo, el registro lo indica y lleva al inicio de sesión.
- Endpoints: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`,
  `GET /api/auth/session`.
- `db/client/supabase-auth.ts`: cliente de Supabase Auth usado solo desde el servidor.
- `backend/auth/session.ts`: sesión en cookies **httpOnly** (`SameSite=Lax`, `Secure` fuera
  de localhost), renovación automática con el refresh token.
- `backend/http/request.ts`: protección CSRF (exige JSON y comprueba `Origin`).
- `backend/http/respond.ts`: traducción única de errores a HTTP (400, 401, 403, 409, 415, 503, 500).
- `db/repositories/user.repository.ts`: perfil del participante vinculado a su cuenta.
- `GET /api/assessments/me`: el participante vuelve a ver su perfil al iniciar sesión.
- Contratos Zod: `RegisterRequest`, `LoginRequest`, `SessionResponse`, `RegisterResponse`,
  `AssessmentResult`, `MyAssessmentResponse`.
- `profileFromScores()` en `@brujula/core`: reconstruye el perfil desde los puntajes guardados.
- `scripts/db-migrate.mjs`: aplica las migraciones con la CLI de Supabase usando
  `SUPABASE_DB_URL` sin mostrarla. CLI `supabase` 3.5.0 como dependencia de desarrollo.

### Cambiado
- **Cuenta obligatoria para hacer el test.** `users.auth_user_id` es obligatorio y único;
  borrar la cuenta borra perfil, test y respuestas (`on delete cascade`).
- `submit_assessment(jsonb)` recibe el id del participante autenticado y copia su etapa y
  ubicación; ya no crea usuarios.
- `POST /api/assessments` exige sesión y solo recibe `{ answers }`; los datos personales
  salen del perfil.
- «Repetir test» / «Nuevo participante» → **«Cerrar sesión»** (el perfil queda en la cuenta).
- La ficha de carrera recupera el perfil desde el backend si no está en la pestaña.
- `SUPABASE_PUBLISHABLE_KEY` pasa a ser obligatoria (Auth); `.env.example` actualizado.
- Pruebas de navegador reescritas: leen las preguntas de `/api/questionnaire` y cubren
  registro, test, cierre e inicio de sesión, correo duplicado y credenciales incorrectas.

### Eliminado
- **Preguntas y opciones de respuesta escritas en el código**: `items.ts`, `form-config.ts`
  (`QUESTIONS`, `SCALE`, `FORM_CONFIG`), `session.ts`, `computeResults` y `demoAnswers` de
  `@brujula/core`. La base de datos es la única fuente; `0002_seed_riasec36.sql` es la carga inicial.
- Componente sin uso `Results.tsx`.
- Modo en memoria de los repositorios: sin Supabase, la API responde 503.
- `GET /api/assessments?email=` (la comprobación se hace al registrarse).

### Verificación
- Typecheck, 648 tests unitarios y build de producción correctos.
- Migraciones 0001–0004 probadas en PostgreSQL embebido: perfil sin cuenta rechazado, una
  cuenta por perfil, test incompleto o de usuario inexistente rechazado, segundo test
  rechazado y borrado en cascada al eliminar la cuenta.
- Contra el Supabase real (sin escribir datos): sesión vacía, login con credenciales
  incorrectas (401), validaciones (400), JSON obligatorio (415), otro origen (403) y
  endpoints protegidos sin sesión (401).

### Registro sin confirmación por correo
- El registro crea la cuenta **ya confirmada** desde el servidor (API de administración de
  Supabase con la clave secreta) e inicia la sesión al instante. No se envía ningún correo,
  sin importar el ajuste «Confirm email» del proyecto. Se elimina el flujo `signUp` público.
- Nueva función `assertEmailAvailable(email)` en `auth.service.ts`: si el correo ya está
  registrado responde **409 «El correo ya se encuentra en uso.»** (código `email_taken`).
  Compara el correo normalizado (mayúsculas y espacios no cuentan).
- Triple protección contra duplicados: comprobación previa, correo único en Supabase Auth y
  `users.email` único. Los registros simultáneos también reciben el mismo mensaje
  (se trata el error 23505 que Auth devuelve en ese caso).
- `RegisterResponse` pasa a ser `{ user }` (siempre con sesión iniciada).
- Probado contra la base real (cuentas temporales borradas): registro con sesión inmediata,
  cuenta confirmada sin correo enviado, duplicado con el mismo correo, en mayúsculas y con
  espacios (409), y 5 registros simultáneos del mismo correo → 1 creado y 4 con 409.

### Base de datos aplicada
- **Migraciones 0001–0004 aplicadas en Supabase** con `node scripts/db-migrate.mjs`
  (registradas en `supabase_migrations.schema_migrations`).
- Datos cargados: 1 instrumento, 5 opciones, 36 preguntas (6 por dimensión), 657 carreras,
  59 instituciones, 7 fuentes de ingresos y 2.489 ofertas.
- La clave pública no puede leer ninguna tabla (RLS) ni ejecutar `submit_assessment`.
- Flujo completo probado contra la base real con una cuenta temporal (borrada después):
  login, sesión en cookies httpOnly, cuestionario desde la base, test incompleto (400),
  test guardado (36 respuestas, 3 recomendaciones), segundo test (409), perfil recuperado,
  cierre de sesión y credenciales incorrectas (401).

---

## [Sin publicar] — 2026-12-09

**Autor:** JoseMiguelSanmartin1999
**Fecha:** 9 de diciembre de 2026

Base de datos en Supabase (PostgreSQL), backend conectado a ella, preguntas
editables desde la base, consentimiento LOPDP, contratos de API con Zod y
actualización de seguridad de Next.js.

### Añadido

#### Base de datos (`supabase/migrations/`)
- **`0001_initial_schema.sql`** — esquema completo (reemplaza al esquema inicial no aplicado):
  - `instruments`: cuestionarios versionados (`riasec36` v1); solo una versión activa por código.
  - `answer_options`: opciones de respuesta (Nada … Totalmente) editables; el valor en
    puntos no puede cambiar si ya hay respuestas que lo usan.
  - `questions`: preguntas editables (texto, orden, dimensión, activa/inactiva). La clave
    (`riasec_01` … `riasec_36`) es inmutable. Posiciones diferibles para reordenar en una transacción.
  - `question_revisions`: historial automático (trigger) de cada edición de una pregunta.
  - `users`: participantes con correo único en minúsculas, consentimiento **obligatorio**
    (`consent_at`, `consent_version`) y `auth_user_id` reservado para Supabase Auth.
  - `assessments`: **un solo test por usuario** (`user_id` único). Una evaluación
    `completed` exige sus 6 puntajes, el código RIASEC y el indicador de empate.
  - `answers`: una fila por respuesta; claves foráneas compuestas impiden responder
    preguntas u opciones de otro instrumento. Las respuestas se pueden corregir (`updated_at`).
  - `assessment_recommendations`: carreras recomendadas en orden.
  - `careers`, `institutions`, `income_sources`, `career_offerings`: catálogo académico
    normalizado, con columnas de perfil RIASEC por carrera listas para el futuro matching.
  - `feedback`: opiniones vinculadas a una evaluación.
  - Row Level Security activado en todas las tablas, sin políticas (solo el backend accede).
- **`0002_seed_riasec36.sql`** — instrumento RIASEC-36 v1, escala de 5 opciones y las 36 preguntas.
- **`0003_seed_career_catalog.sql`** — 657 carreras, 59 instituciones, 2.489 ofertas y
  7 fuentes de ingresos; aborta si se pierde alguna fila.
- **`0004_submit_assessment.sql`** — función `submit_assessment(jsonb)`: guarda usuario,
  consentimiento, evaluación, respuestas y recomendaciones en **una sola transacción** y
  verifica que estén todas las preguntas activas. Ejecutable solo por `service_role`.
- `scripts/generate-seed-migrations.mjs` — genera 0002 y 0003 desde `items.ts` y los JSON
  del catálogo, para que la base y el código no se desalineen.

#### Backend (`apps/web/`)
- `GET /api/questionnaire` — devuelve las preguntas y opciones activas desde la base.
- `backend/services/questionnaire.service.ts` — valida el instrumento activo
  (36 preguntas para las 3 etapas de 12, al menos 2 opciones, las 6 dimensiones presentes).
- `db/repositories/instrument.repository.ts` — lectura del cuestionario (Supabase y memoria).
- `db/errors.ts` — errores de persistencia (`ParticipantAlreadyExistsError`, `IncompleteAnswersError`).
- `SupabaseRestError` y `supabaseRpc()` en el cliente REST, con código SQLSTATE para traducir errores.
- `backend/validators/parse.ts` — validación de entradas con contratos Zod.

#### Contratos de API (`apps/web/contracts/`, Zod 4)
- Fuente única para servidor y navegador: `SubmitAssessmentRequest/Response`,
  `EmailAvailabilityQuery/Response`, `QuestionnaireResponse`, `FeedbackRequest/Response`,
  `AdminAssessmentsQuery`, `ApiError` y `RiasecProfile`.
- `apps/web/lib/http.ts` — `readApiResponse()` valida en el navegador cada respuesta de la API.
- 16 tests de contratos (`contracts.spec.ts`), incluidos en Vitest.

#### Núcleo (`packages/brujula-core`)
- `computeProfile(items, answers, scale)` — calcula el perfil RIASEC con preguntas y
  dimensiones dinámicas (las de la base). `computeResults` lo reutiliza; mismos resultados.
- `consent.ts` — `CONSENT_VERSION` y `CONSENT_TEXT` (borrador; pendiente de revisión legal).
- Tests de `computeProfile`.

#### Interfaz
- Registro con **correo** y **casilla de consentimiento**; comprueba antes de empezar si el
  correo ya hizo el test.
- Las preguntas se cargan desde la API, con pantallas de carga y error con «Reintentar».
- Pantalla de error al guardar con reintento sin perder las respuestas.

### Cambiado
- `POST /api/assessments` recalcula los puntajes en el servidor con las preguntas y
  dimensiones de la base, valida respuestas contra el cuestionario activo y responde
  `409 already_completed` si el correo ya hizo el test (sin importar mayúsculas o espacios).
- El frontend guarda el test en el backend (`httpAssessmentGateway`) en lugar de solo en la
  pestaña; el perfil mostrado es el calculado por el servidor.
- `StageProgress` y el renderer usan el orden de preguntas de la base en lugar del código.
- Botón «Repetir test» → **«Nuevo participante»**, con texto que explica que cada persona
  hace el test una sola vez.
- Route handlers como adaptadores finos con respuestas tipadas por contrato y registro de errores.
- Variables de entorno: se acepta la clave nueva `SUPABASE_SECRET_KEY` (`sb_secret_…`),
  además de la antigua `SUPABASE_SERVICE_ROLE_KEY`. Antes, con la clave nueva configurada,
  el backend usaba memoria sin avisar. `.env.example` actualizado.
- Tests de navegador (`e2e/`) adaptados a correo, consentimiento y rechazo del segundo test.

### Eliminado
- Validación manual campo a campo (`validateAssessmentPayload`, `assertValidEmail`,
  `validateFeedbackMessage`), sustituida por los contratos Zod.
- Extensión `pgcrypto` en la migración (`gen_random_uuid()` es nativa desde PostgreSQL 13).

### Seguridad
- **Next.js 16.4.2 → 16.5.1** por un aviso de seguridad publicado (versión exacta fijada).
- **Zod 4.6.7** en `apps/web` para los contratos (los paquetes `@quill/*` siguen en Zod 3.25).
- Función `submit_assessment` sin permiso de ejecución para `anon` ni `authenticated`.

### Verificación
- Typecheck, 649 tests unitarios y build de producción correctos.
- Migraciones 0001–0004 probadas en PostgreSQL embebido (PGlite): conteos, flujo completo
  y todas las reglas de negocio (permitidas y rechazadas).
- API probada en modo memoria: consentimiento, correo duplicado, respuestas incompletas o
  fuera de escala, JSON inválido, opiniones y cuestionario.

### Pendiente
- Aplicar las migraciones 0001–0004 en el proyecto de Supabase.
- Revisión legal del texto de consentimiento (`packages/brujula-core/src/consent.ts`).
- Ejecutar los tests de navegador (`npx playwright install chromium` y `npm run test:e2e`).
- Vulnerabilidades restantes en dependencias: `zod` 3 en `@quill/*` (alta) y
  `vitest`/`tinypool` (solo desarrollo). Requieren actualizaciones mayores.
- Actualizar el README, que aún describe la app sin base de datos.
