'use client';
// Acceso del navegador a /api/admin/*. El servidor comprueba el rol en cada llamada.
import { useCallback, useEffect, useState } from 'react';
import type { z } from 'zod';
import {
  AdminOk,
  EmailMyAssessmentResponse,
  type Role,
  type UpdateCareerProfileRequest,
  type UpdateQuestionRequest,
} from '../contracts';
import { postJson, readApiResponse } from './http';

export type Filters = Record<string, string | undefined>;

/** «?a=1&b=2» sin los filtros vacíos (cadena vacía si no hay ninguno). */
export function toQuery(filters: Filters): string {
  const params = new URLSearchParams(Object.entries(filters).filter((e): e is [string, string] => !!e[1]));
  return params.size ? `?${params}` : '';
}

/**
 * Carga un recurso del panel y lo valida con su contrato. Mientras llega el
 * siguiente (otro filtro u otra página) conserva el anterior; si varias
 * respuestas llegan desordenadas, solo cuenta la última petición.
 */
export function useAdminData<S extends z.ZodType>(path: string, schema: S) {
  const [state, setState] = useState<{ data: z.output<S> | null; error: string; loading: boolean }>({ data: null, error: '', loading: true });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: '' }));
    fetch(`/api/admin/${path}`, { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
      .then((response) => readApiResponse(response, schema, 'No se pudieron cargar los datos.'))
      .then((data) => { if (!controller.signal.aborted) setState({ data, error: '', loading: false }); })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({ data: null, error: error instanceof Error ? error.message : 'No se pudieron cargar los datos.', loading: false });
      });
    return () => controller.abort();
  }, [path, schema, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}

async function patch(path: string, body: unknown): Promise<void> {
  const response = await fetch(`/api/admin/${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(body),
  });
  await readApiResponse(response, AdminOk, 'No se pudieron guardar los cambios.');
}

export const adminGateway = {
  async resendMail(participantId: string): Promise<string> {
    const response = await postJson(`/api/admin/participants/${participantId}/email`);
    return (await readApiResponse(response, EmailMyAssessmentResponse, 'No se pudo reenviar el correo.')).email;
  },
  updateQuestion: (id: string, body: UpdateQuestionRequest) => patch(`catalog/questions/${id}`, body),
  updateOption: (value: number, label: string) => patch(`catalog/options/${value}`, { label }),
  updateCareerProfile: (id: string, body: UpdateCareerProfileRequest) => patch(`catalog/careers/${id}`, body),
  setRole: (accountId: string, role: Role) => patch(`accounts/${accountId}/role`, { role }),
};

// -----------------------------------------------------------------------------
// Formato
// -----------------------------------------------------------------------------

const ZONE = 'America/Guayaquil';
export const formatNumber = (value: number, digits = 0) =>
  new Intl.NumberFormat('es-EC', { maximumFractionDigits: digits }).format(value);
export const formatPercent = (part: number, total: number) => (total ? `${formatNumber((part / total) * 100, 1)} %` : '—');
export const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-EC', { timeZone: ZONE, day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const formatDateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('es-EC', { timeZone: ZONE, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
/** Día suelto «2026-12-13» → «13 dic» (sin convertir de zona horaria). */
export const formatDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('es-EC', { timeZone: 'UTC', day: 'numeric', month: 'short' });
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
