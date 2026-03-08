/**
 * @jest-environment node
 */
import { z } from "zod";

// Recreate schemas for testing since they are not exported
const TeacherNameSchema = z.object({
    teacherName: z.string()
        .min(5, "O nome deve ter no mínimo 5 caracteres")
        .max(100, "O nome deve ter no máximo 100 caracteres")
        .regex(/^[a-zA-ZÀ-ÿ\s]+$/, "O nome deve conter apenas letras, espaços e acentos"),
});

const CourseSchema = z.object({
    name: z.string().min(1, "Nome é obrigatório").max(100),
    description: z.string().max(500).optional(),
    duration: z.number().min(1).max(12),
    coordinator: z.string().min(1, "Coordenador é obrigatório"),
    status: z.enum(["active", "inactive"]).default("active"),
    image: z.string().url().optional().or(z.literal("")),
});

describe("Teacher Validation Schemas", () => {
    describe("TeacherNameSchema", () => {
        it("should validate a correct teacher name", () => {
            const result = TeacherNameSchema.safeParse({ teacherName: "João Silva" });
            expect(result.success).toBe(true);
        });

        it("should reject names shorter than 5 chars", () => {
            const result = TeacherNameSchema.safeParse({ teacherName: "Ana" });
            expect(result.success).toBe(false);
        });

        it("should reject names with special chars", () => {
            const result = TeacherNameSchema.safeParse({ teacherName: "João_Silva123" });
            expect(result.success).toBe(false);
        });
    });

    describe("CourseSchema", () => {
        it("should validate a correct course", () => {
            const result = CourseSchema.safeParse({
                name: "Inteligência Artificial",
                description: "Curso de IA",
                duration: 8,
                coordinator: "Dr. Turing",
                status: "active",
                image: "https://example.com/image.png"
            });
            expect(result.success).toBe(true);
        });

        it("should reject empty name", () => {
            const result = CourseSchema.safeParse({
                name: "",
                duration: 8,
                coordinator: "Dr. Turing"
            });
            expect(result.success).toBe(false);
        });

        it("should reject invalid duration", () => {
            const result = CourseSchema.safeParse({
                name: "IA",
                duration: 15,
                coordinator: "Dr. Turing"
            });
            expect(result.success).toBe(false);
        });
    });
});
