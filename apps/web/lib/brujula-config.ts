import { findThemePreset } from "@quill/engine/browser";
import { formConfigSchema } from "@quill/types";
import type { Questionnaire } from "./questionnaire";

/** Etapas de la interfaz: 3 × 12 preguntas (ver StageProgress). */
export const STAGE_SIZE = 12;
export type ThemeId = "dforms" | "control-room" | "ocean";
export type TransitionId = "slide" | "fade" | "none";
export interface Appearance {
  theme: ThemeId;
  transition: TransitionId;
  autoAdvance: boolean;
}
export const DEFAULT_APPEARANCE: Appearance = {
  theme: "control-room",
  transition: "fade",
  autoAdvance: true,
};
export const THEMES = [
  { id: "dforms", label: "Claro", color: "#3ddc84", background: "#ffffff" },
  {
    id: "control-room",
    label: "Oscuro",
    color: "#d3e750",
    background: "#0a0c0e",
  },
  { id: "ocean", label: "Océano", color: "#1f6feb", background: "#f4f8fb" },
] as const;
export function readAppearance(raw: string | null): Appearance {
  try {
    const v = JSON.parse(raw ?? "{}") as Partial<Appearance>;
    return {
      theme: THEMES.some((t) => t.id === v.theme)
        ? v.theme!
        : DEFAULT_APPEARANCE.theme,
      transition: ["slide", "fade", "none"].includes(v.transition ?? "")
        ? v.transition!
        : DEFAULT_APPEARANCE.transition,
      autoAdvance: typeof v.autoAdvance === "boolean" ? v.autoAdvance : false,
    };
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}
/** Configuración del formulario Dapta a partir del cuestionario de la base de datos. */
export function buildNativeConfig(
  questionnaire: Questionnaire,
  appearance: Appearance = DEFAULT_APPEARANCE,
) {
  const preset = findThemePreset(appearance.theme)!;
  const total = questionnaire.questions.length;
  return formConfigSchema.parse({
    version: 1,
    title: "Brújula",
    language: "es",
    layout: "slides",
    scoring: { enabled: true },
    labels: { back: "Atrás", next: "Continuar", submit: "Ver mi perfil" },
    branding: {
      themePreset: preset.id,
      background: preset.background,
      foreground: preset.foreground,
      primaryColor: preset.primaryColor,
      fontFamily: preset.font,
      radius: "round",
      buttonStyle: preset.buttonStyle,
      buttonFullWidth: true,
      progressStyle: "bar",
      contentWidth: "wide",
      contentAlign: "left",
      transition: appearance.transition,
      logo:
        appearance.theme === "control-room"
          ? "/brujula-dark.svg"
          : "/brujula-light.svg",
    },
    cover: {
      enabled: false,
      eyebrow: "TU FUTURO, TU CAMINO",
      headline: "Tu próximo paso empieza por ti.",
      subheadline:
        "Descubre lo que te mueve, reconoce tus habilidades y explora hacia dónde puedes ir.",
      trustBadge: "Tu perfil de intereses",
      ctaText: "Encontrar mi rumbo",
      bannerText: null,
    },
    steps: questionnaire.questions.map((q, i) => ({
      key: q.key,
      type: "multiple_choice",
      question: q.text,
      required: true,
      flowGroup: "qualification",
      scoringEnabled: true,
      helper: `Etapa ${Math.floor(i / STAGE_SIZE) + 1} · Pregunta ${i + 1} de ${total}`,
      optionLayout: "list",
      options: questionnaire.options.map((o) => ({
        value: String(o.value),
        label: `${o.value} · ${o.label}`,
        points: o.value,
      })),
    })),
    reveal: {
      enabled: false,
      headline: "Tu perfil está tomando forma.",
      subtitle:
        "Reuniendo tus intereses y competencias para mostrar tus resultados.",
      durationMs: 1600,
      loader: "bar",
      loaderSize: "lg",
      textSize: "lg",
    },
  });
}
