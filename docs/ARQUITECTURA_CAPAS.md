# Arquitectura en capas (Frontend, Backend y DB)

El proyecto mantiene intacto el frontend original y queda organizado en tres capas desacopladas, listas para desplegarse como un único servicio Next.js en Railway + PostgreSQL en Supabase.

## 1. Capa Frontend (`apps/web/app`, `components`, `dapta`, `lib`)

- **Páginas y UI**: `apps/web/app/page.tsx`, `apps/web/app/carreras/[slug]/page.tsx`, `apps/web/components/*`, `apps/web/dapta/*`.
- **Adaptadores de cliente**: `apps/web/lib/assessment.ts`, `apps/web/lib/career-service.ts`, `apps/web/lib/export-pdf.ts`.
- **Estado actual**: Sigue funcionando con `localAssessmentGateway` y `localCareerGateway` para no romper ninguna pantalla ni flujo existente.

## 2. Capa Backend (`apps/web/backend/` y `apps/web/app/api/`)

- **Adaptadores HTTP (`apps/web/app/api/`)**:
  - `GET /api/health` — Estado del servicio y modo de base de datos (`supabase` o `memory`).
  - `GET /api/assessments?email=...` — Verifica disponibilidad de correo (1 encuesta por correo).
  - `POST /api/assessments` — Valida datos, recalcula RIASEC en servidor con `@brujula/core`, guarda en DB y dispara correo.
  - `GET /api/careers` — Lista carreras según provincia/cantón (punto de entrada para el futuro matching).
  - `POST /api/feedback` — Registra opiniones opcionales.
  - `GET /api/admin/assessments` — Lista evaluaciones para el panel administrativo (protegida por `admin-guard.ts`).
- **Módulos internos (`apps/web/backend/`)**:
  - `config/env.ts` — Lectura tipada de variables de entorno.
  - `errors/app-errors.ts` — Errores tipados (`ValidationError`, `DuplicateEmailError`).
  - `validators/assessment.validator.ts` — Validadores puros de entrada.
  - `auth/admin-guard.ts` — Control de acceso para rutas administrativas.
  - `services/` — Casos de uso (`assessment.service.ts`, `career.service.ts`, `mail.service.ts`, `feedback.service.ts`).

## 3. Capa Base de Datos (`apps/web/db/` y `supabase/`)

- **Esquema SQL**: `supabase/migrations/0001_initial_schema.sql` define las tablas `assessments` (con `unique(email)`), `feedback` y `careers_catalog`, además de políticas RLS.
- **Cliente y repositorios (`apps/web/db/`)**:
  - `client/supabase-rest.ts` — Cliente HTTP PostgREST para Supabase sin dependencias externas adicionales.
  - `repositories/` — Interfaces `AssessmentRepository` y `FeedbackRepository` con implementaciones para Supabase (`Supabase*Repository`) e `InMemory*Repository` para desarrollo local sin `.env`.
  - `index.ts` — Fábrica de repositorios según configuración de entorno.
  - `types.ts` — Modelos y DTOs de persistencia.
