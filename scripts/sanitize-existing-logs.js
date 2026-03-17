/**
 * One-time script to generate sanitized versions of existing PII log files.
 *
 * Reads local.* files (raw PII) and produces sanitized versions (for git).
 * Run once after renaming existing files to local.* prefix.
 *
 * Usage: node scripts/sanitize-existing-logs.js
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function sha256Short(value) {
    return crypto.createHash('sha256').update(value).digest('hex').substring(0, 12);
}

function hashEmail(email) {
    if (!email || email === 'N/A') return email;
    return `[EMAIL:${sha256Short(email.toLowerCase().trim())}]`;
}

function hashName(name) {
    if (!name || name === 'N/A' || name === 'Desconhecido') return name;
    return `[NOME:${sha256Short(name.toLowerCase().trim())}]`;
}

function hashPhone(phone) {
    if (!phone || phone === 'N/A') return phone;
    return `[TEL:${sha256Short(phone.replace(/\D/g, ''))}]`;
}

function hashMatricula(matricula) {
    if (!matricula || matricula === 'N/A') return matricula;
    return `[MAT:${sha256Short(matricula.trim())}]`;
}

function sanitizeLogText(text) {
    let sanitized = text;

    // Email addresses
    sanitized = sanitized.replace(
        /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
        (match) => hashEmail(match)
    );

    // File paths with usernames (C:\Users\username\...)
    sanitized = sanitized.replace(
        /C:\\Users\\[^\\]+\\/g,
        'C:\\Users\\[USER]\\'
    );

    return sanitized;
}

function sanitizeReport(content) {
    const lines = content.split('\n');
    return lines.map((rawLine) => {
        // Strip \r for regex matching on Windows
        const line = rawLine.replace(/\r$/, '');
        const cr = rawLine.endsWith('\r') ? '\r' : '';

        // Phone list format: "NAME | PHONE | MATRICULA"
        if (line.includes(' | ')) {
            const parts = line.split(' | ');
            if (parts.length === 3 && !line.includes('Nome') && !line.includes('---')) {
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

        return rawLine;
    }).join('\n');
}

// Process files
const filesToProcess = [
    {
        local: 'local.import_process.log',
        output: 'import_process.log',
        type: 'log'
    },
    {
        local: 'local.lista_telefones.txt',
        output: 'lista_telefones.txt',
        type: 'report'
    },
    {
        local: 'local.lista_telefones_v2.txt',
        output: 'lista_telefones_v2.txt',
        type: 'report'
    },
    {
        local: 'local.relatorio_diario_completo.txt',
        output: 'relatorio_diario_completo.txt',
        type: 'report'
    }
];

let processed = 0;

filesToProcess.forEach(({ local, output, type }) => {
    const localPath = path.join(ROOT, local);
    const outputPath = path.join(ROOT, output);

    if (!fs.existsSync(localPath)) {
        console.log(`[SKIP] ${local} not found.`);
        return;
    }

    const raw = fs.readFileSync(localPath, 'utf8');
    const sanitized = type === 'report' ? sanitizeReport(raw) : sanitizeLogText(raw);
    fs.writeFileSync(outputPath, sanitized, 'utf8');
    console.log(`[OK] ${local} → ${output} (sanitized)`);
    processed++;
});

// Also handle import_report_*.json files
const reportFiles = fs.readdirSync(ROOT).filter(f => f.startsWith('local.import_report_') && f.endsWith('.json'));
reportFiles.forEach(localFile => {
    const localPath = path.join(ROOT, localFile);
    const outputFile = localFile.replace('local.', '');
    const outputPath = path.join(ROOT, outputFile);

    const raw = fs.readFileSync(localPath, 'utf8');
    // JSON reports may contain matricula/names in details
    const sanitized = sanitizeLogText(raw);
    fs.writeFileSync(outputPath, sanitized, 'utf8');
    console.log(`[OK] ${localFile} → ${outputFile} (sanitized)`);
    processed++;
});

console.log(`\nDone. ${processed} file(s) sanitized.`);
