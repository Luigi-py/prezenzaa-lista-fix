function normalizeStudentText(value: unknown): string | null {
    if (typeof value !== "string") return null;

    const normalized = value.trim().replace(/\s+/g, " ");
    return normalized.length > 0 ? normalized : null;
}

export function isGenericStudentName(value: unknown): boolean {
    const normalized = normalizeStudentText(value);

    if (!normalized) return true;

    const lowerValue = normalized.toLowerCase();
    if (lowerValue === "aluno" || lowerValue === "aluno google") return true;
    if (!lowerValue.startsWith("aluno")) return false;

    const suffix = normalized.slice(5).trim();
    if (!suffix) return true;

    const lowerSuffix = suffix.toLowerCase();
    if (lowerSuffix === "google") return true;

    return (/[0-9]/.test(suffix) || /^\([A-Za-z0-9._-]+\)$/.test(suffix))
        && /^[()A-Za-z0-9._\-\s]+$/.test(suffix);
}

export function getMeaningfulStudentName(...candidates: unknown[]): string | null {
    for (const candidate of candidates) {
        const normalized = normalizeStudentText(candidate);
        if (normalized && !isGenericStudentName(normalized)) {
            return normalized;
        }
    }

    return null;
}

export function getStudentFallbackName(matricula?: unknown, neutralFallback = "Aluno"): string {
    const normalizedMatricula = normalizeStudentText(matricula);

    if (!normalizedMatricula || normalizedMatricula.toLowerCase() === "n/a") {
        return neutralFallback;
    }

    return `Aluno ${normalizedMatricula}`;
}

export function resolveStudentDisplayName(options: {
    candidates?: unknown[];
    matricula?: unknown;
    neutralFallback?: string;
}) {
    const { candidates = [], matricula, neutralFallback = "Aluno" } = options;

    return getMeaningfulStudentName(...candidates)
        || getStudentFallbackName(matricula, neutralFallback);
}

export { normalizeStudentText };