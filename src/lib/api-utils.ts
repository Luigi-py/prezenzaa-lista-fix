import { NextResponse } from "next/server";
import { ZodError } from "zod";

// Rate Limiting Helper (In-Memory)
const rateLimitMap = new Map<string, { count: number; lastReset: number }>();
const LIMIT = 100; // requests
const WINDOW = 60 * 1000; // 1 minute

export function checkRateLimit(ip: string): boolean {
    const now = Date.now();
    const record = rateLimitMap.get(ip) || { count: 0, lastReset: now };

    if (now - record.lastReset > WINDOW) {
        record.count = 0;
        record.lastReset = now;
    }

    if (record.count >= LIMIT) {
        return false;
    }

    record.count++;
    rateLimitMap.set(ip, record);
    return true;
}

// Standard Response Helper (RFC 7807)
export function apiResponse(data: any, status = 200) {
    return NextResponse.json(data, { status });
}

export function apiError(error: any, status = 500) {
    console.error("API Error:", error);

    if (error instanceof ZodError) {
        return NextResponse.json({
            type: "https://tools.ietf.org/html/rfc7807",
            title: "Validation Error",
            status: 400,
            detail: "Request validation failed",
            message: "Erro de validação nos dados enviados.", // Added for frontend compat
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            errors: (error as any).errors
        }, { status: 400 });
    }

    const message = error.message || "Internal Server Error";
    return NextResponse.json({
        type: "https://tools.ietf.org/html/rfc7807",
        title: status === 404 ? "Not Found" : "Server Error",
        status,
        detail: message,
        message: message // Added for frontend compat
    }, { status });
}
