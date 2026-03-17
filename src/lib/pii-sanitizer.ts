import { createHash } from "crypto";

/**
 * PII Sanitizer for LGPD Compliance.
 *
 * Provides hashing and masking utilities for Personally Identifiable Information (PII)
 * to ensure logs committed to version control do not contain raw personal data.
 *
 * Raw data should only exist in local.* files (gitignored).
 * Sanitized data goes into regular files safe for git.
 */

function sha256Short(value: string): string {
    return createHash("sha256").update(value).digest("hex").substring(0, 12);
}

/** Hash an email: `user@domain.com` → `[EMAIL:a1b2c3d4e5f6]` */
export function hashEmail(email: string): string {
    if (!email || email === "N/A") return email;
    return `[EMAIL:${sha256Short(email.toLowerCase().trim())}]`;
}

/** Hash a full name: `JOÃO SILVA` → `[NOME:a1b2c3d4e5f6]` */
export function hashName(name: string): string {
    if (!name || name === "N/A" || name === "Desconhecido") return name;
    return `[NOME:${sha256Short(name.toLowerCase().trim())}]`;
}

/** Hash a phone number: `62999001234` → `[TEL:a1b2c3d4e5f6]` */
export function hashPhone(phone: string): string {
    if (!phone || phone === "N/A") return phone;
    return `[TEL:${sha256Short(phone.replace(/\D/g, ""))}]`;
}

/** Hash a matricula: `202604477` → `[MAT:a1b2c3d4e5f6]` */
export function hashMatricula(matricula: string): string {
    if (!matricula || matricula === "N/A") return matricula;
    return `[MAT:${sha256Short(matricula.trim())}]`;
}

/** Hash an IP address: `192.168.1.1` → `[IP:a1b2c3d4e5f6]` */
export function hashIP(ip: string): string {
    if (!ip || ip === "N/A" || ip === "unknown") return ip;
    return `[IP:${sha256Short(ip.trim())}]`;
}

/** Hash a UID: `abc123xyz` → `[UID:a1b2c3d4e5f6]` */
export function hashUID(uid: string): string {
    if (!uid || uid === "N/A") return uid;
    return `[UID:${sha256Short(uid.trim())}]`;
}

/**
 * Sanitize a full log line or text block containing PII patterns.
 * Detects and replaces common PII patterns found in the application's logs.
 */
export function sanitizeLogText(text: string): string {
    let sanitized = text;

    // Email addresses (anything@domain.tld)
    sanitized = sanitized.replace(
        /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
        (match) => hashEmail(match)
    );

    // Brazilian phone numbers (various formats)
    sanitized = sanitized.replace(
        /(?:\+?55)?[\s-]?(?:\(?\d{2}\)?[\s-]?)?\d{4,5}[\s-]?\d{4}\b/g,
        (match) => {
            const digits = match.replace(/\D/g, "");
            if (digits.length >= 10) return hashPhone(match);
            return match;
        }
    );

    // Matricula patterns (6-10 digit student IDs)
    // Be careful not to match timestamps, ports, etc.
    sanitized = sanitized.replace(
        /\b(20\d{7})\b/g,
        (match) => hashMatricula(match)
    );

    return sanitized;
}

/**
 * Sanitize a structured attendance/phone report.
 * Hashes names, phones, and matriculas while preserving structure.
 */
export function sanitizeReport(content: string): string {
    const lines = content.split("\n");
    return lines.map((rawLine) => {
        // Strip \r for regex matching (Windows line endings)
        const line = rawLine.replace(/\r$/, "");
        const cr = rawLine.endsWith("\r") ? "\r" : "";

        // Phone list format: "NAME | PHONE | MATRICULA"
        if (line.includes(" | ")) {
            const parts = line.split(" | ");
            if (parts.length === 3) {
                return `${hashName(parts[0].trim())} | ${hashPhone(parts[1].trim())} | ${hashMatricula(parts[2].trim())}${cr}`;
            }
        }

        // Attendance format: "[TIME] NAME (MATRICULA)"
        const attendanceMatch = line.match(/^(\[[\d:]+\])\s+(.+?)\s+\(([^)]+)\)$/);
        if (attendanceMatch) {
            return `${attendanceMatch[1]} ${hashName(attendanceMatch[2])} (${hashMatricula(attendanceMatch[3])})${cr}`;
        }

        // Absent format: "- NAME (MATRICULA)"
        const absentMatch = line.match(/^-\s+(.+?)\s+\(([^)]+)\)$/);
        if (absentMatch) {
            return `- ${hashName(absentMatch[1])} (${hashMatricula(absentMatch[2])})${cr}`;
        }

        // Professor format: "Professor: NAME (EMAIL)"
        const profMatch = line.match(/^(Professor:\s+)(.+?)\s+\(([^)]+@[^)]+)\)$/);
        if (profMatch) {
            return `${profMatch[1]}${hashName(profMatch[2])} (${hashEmail(profMatch[3])})${cr}`;
        }

        // Audit table format: "MATRICULA | NAME | TIME | STATUS | IP"
        const auditMatch = line.match(/^(.+?)\s+\|\s+(.+?)\s+\|\s+(.+?)\s+\|\s+(.+?)\s+\|\s+(.+)$/);
        if (auditMatch && !line.includes("Matrícula") && !line.includes("---")) {
            return `${hashMatricula(auditMatch[1].trim())} | ${hashName(auditMatch[2].trim())} | ${auditMatch[3].trim()} | ${auditMatch[4].trim()} | ${hashIP(auditMatch[5].trim())}${cr}`;
        }

        // Generic email in log lines: [EXISTS] email@domain
        const existsMatch = line.match(/^(\[.*?\])\s+(\S+@\S+)$/);
        if (existsMatch) {
            return `${existsMatch[1]} ${hashEmail(existsMatch[2])}${cr}`;
        }

        // SKIPPED/ERROR rows with JSON containing PII
        if (line.includes('"matricula"') || line.includes('"nome"') || line.includes('"Nome"')) {
            return sanitizeLogText(line) + cr;
        }

        return rawLine;
    }).join("\n");
}

/**
 * Mask a value for console.log output (partial visibility).
 * Shows first 3 and last 2 chars: `user@email.com` → `use***om`
 */
export function maskForLog(value: string): string {
    if (!value || value.length <= 5) return "***";
    return value.substring(0, 3) + "***" + value.substring(value.length - 2);
}
