import * as fs from "fs";
import * as path from "path";
import { sanitizeReport, sanitizeLogText } from "./pii-sanitizer";

/**
 * Dual Logger for LGPD Compliance.
 *
 * Every log/report file is written in two versions:
 *   - `local.<filename>` — Raw PII data, for local use only (gitignored)
 *   - `<filename>`        — Sanitized/hashed PII, safe for git
 *
 * This ensures audit traceability in git without exposing personal data.
 */

export interface DualLoggerOptions {
    /** Base directory for output files. Defaults to process.cwd(). */
    dir?: string;
    /** The filename (without `local.` prefix). E.g., `import_process.log` */
    filename: string;
    /** Whether to use report-aware sanitization (for structured reports) vs generic line-based */
    isReport?: boolean;
}

/**
 * Write content to both local (raw) and git-safe (sanitized) files.
 */
export function writeDual(options: DualLoggerOptions, content: string): void {
    const dir = options.dir || process.cwd();

    const localPath = path.join(dir, `local.${options.filename}`);
    const sanitizedPath = path.join(dir, options.filename);

    // Raw PII → local file (gitignored)
    fs.writeFileSync(localPath, content, "utf8");

    // Sanitized → git-tracked file
    const sanitized = options.isReport
        ? sanitizeReport(content)
        : sanitizeLogText(content);
    fs.writeFileSync(sanitizedPath, sanitized, "utf8");
}

/**
 * Append content to both local (raw) and git-safe (sanitized) files.
 */
export function appendDual(options: DualLoggerOptions, content: string): void {
    const dir = options.dir || process.cwd();

    const localPath = path.join(dir, `local.${options.filename}`);
    const sanitizedPath = path.join(dir, options.filename);

    // Raw PII → local file (gitignored)
    fs.appendFileSync(localPath, content, "utf8");

    // Sanitized → git-tracked file
    const sanitized = options.isReport
        ? sanitizeReport(content)
        : sanitizeLogText(content);
    fs.appendFileSync(sanitizedPath, sanitized, "utf8");
}

/**
 * Creates a timestamped log appender that writes to both local and sanitized files.
 * Useful for import processes and similar batch operations.
 */
export function createDualLogAppender(options: DualLoggerOptions) {
    const dir = options.dir || process.cwd();
    const localPath = path.join(dir, `local.${options.filename}`);
    const sanitizedPath = path.join(dir, options.filename);

    return {
        log(message: string): void {
            const timestamped = `[${new Date().toISOString()}] ${message}\n`;
            fs.appendFileSync(localPath, timestamped, "utf8");
            fs.appendFileSync(sanitizedPath, sanitizeLogText(timestamped), "utf8");
        },

        /** Write a raw line (no sanitization) to both — use for non-PII content */
        logSafe(message: string): void {
            const timestamped = `[${new Date().toISOString()}] ${message}\n`;
            fs.appendFileSync(localPath, timestamped, "utf8");
            fs.appendFileSync(sanitizedPath, timestamped, "utf8");
        },

        /** Write raw content to local only, sanitized to git-tracked */
        logReport(content: string): void {
            fs.appendFileSync(localPath, content, "utf8");
            fs.appendFileSync(sanitizedPath, sanitizeReport(content), "utf8");
        },

        /** Get paths for reference */
        paths: { local: localPath, sanitized: sanitizedPath },
    };
}
