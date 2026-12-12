// Adaptador local del renderer de Dapta: no envía nada. El test se guarda en
// app/page.tsx con POST /api/assessments.
import type {
  BookingCallbackInput,
  SubmissionVisit,
  UploadPresignInput,
} from "@quill/types";

export interface SubmitVerdict {
  ok: boolean;
  score?: number;
  outcome?: string | null;
  message?: string;
  error?: string;
}
export type PublicFormEvent = {
  type: string;
  stepIndex?: number | null;
  stepKey?: string | null;
};
export async function submitForm(
  _account: string,
  _slug: string,
  payload: {
    sessionId: string;
    data: Record<string, unknown>;
    partial?: boolean;
    locale?: "en" | "es";
    captchaToken?: string;
    hp?: string;
    visit?: SubmissionVisit;
  },
): Promise<SubmitVerdict> {
  // El renderer ya exige cada pregunta obligatoria. El cálculo y la validación
  // definitiva los hace el servidor con las preguntas de la base (POST /api/assessments).
  void payload;
  return { ok: true, outcome: null };
}
export async function recordEvent(
  _account: string,
  _slug: string,
  _payload: { sessionId: string } & PublicFormEvent,
): Promise<void> {}
export async function recordEvents(
  _account: string,
  _slug: string,
  _payload: { sessionId: string; events: PublicFormEvent[] },
): Promise<void> {}
export async function recordBooking(
  _account: string,
  _slug: string,
  _payload: BookingCallbackInput,
): Promise<void> {}
type UploadVerdict =
  | { ok: true; upload: { url: string; key: string; contentType: string } }
  | { ok: false; message: string };
export async function presignUpload(
  _account: string,
  _slug: string,
  _payload: UploadPresignInput,
): Promise<UploadVerdict> {
  return { ok: false, message: "Esta prueba no utiliza carga de archivos." };
}
