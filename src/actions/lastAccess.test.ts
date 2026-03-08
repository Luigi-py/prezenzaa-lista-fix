import { login } from "./auth";
import { getAllTeacherStudents } from "./teacher";
import { db } from "@/lib/firebase-admin";

// Mock db and auth
jest.mock("@/lib/firebase-admin", () => ({
    db: {
        collection: jest.fn().mockReturnThis(),
        doc: jest.fn().mockReturnThis(),
        update: jest.fn(),
        where: jest.fn().mockReturnThis(),
        get: jest.fn(),
        getAll: jest.fn()
    },
    auth: {
        getUserByEmail: jest.fn()
    }
}));

// Mock cookies
jest.mock("next/headers", () => ({
    cookies: jest.fn().mockResolvedValue({
        set: jest.fn(),
        get: jest.fn()
    })
}));

describe("Funcionalidade de Último Acesso", () => {
    
    test("Deve atualizar lastAccess ao fazer login", async () => {
        // Setup mock for login
        const email = "aluno@teste.com";
        const uid = "uid-123";
        
        // Mock auth.getUserByEmail to return user
        (require("@/lib/firebase-admin").auth.getUserByEmail as jest.Mock).mockResolvedValue({ uid, email });
        
        // Mock db.doc().update
        const updateMock = jest.fn();
        (db.collection as jest.Mock).mockReturnValue({
            doc: jest.fn().mockReturnValue({
                update: updateMock,
                get: jest.fn().mockResolvedValue({ exists: true, data: () => ({ role: "STUDENT" }) })
            }),
            where: jest.fn().mockReturnThis(),
            limit: jest.fn().mockReturnThis(),
            get: jest.fn().mockResolvedValue({ empty: true }) // for email check recovery
        });

        await login("student", email, "password");
        
        // Verify update was called with ISO string
        expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({
            lastAccess: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
        }));
    });

    test("Deve retornar lastAccess na lista de alunos do professor", async () => {
        // Mock classes fetch
        const classData = { 
            className: "Turma A", 
            students: [{ matricula: "123", uid: "uid-123", name: "João" }] 
        };
        
        (db.collection as jest.Mock).mockReturnValue({
            where: jest.fn().mockReturnThis(),
            get: jest.fn().mockResolvedValue({
                empty: false,
                docs: [{ id: "class-1", data: () => classData }]
            }),
            doc: jest.fn() // other calls
        });

        // Mock db.getAll for user details
        (db.getAll as jest.Mock).mockResolvedValue([
            {
                exists: true,
                data: () => ({ 
                    matricula: "123", 
                    name: "João", 
                    lastAccess: "2023-10-27T10:00:00.000Z" 
                })
            }
        ]);

        const students = await getAllTeacherStudents("teacher-123");
        
        expect(students).toHaveLength(1);
        expect(students[0].lastAccess).toBe("2023-10-27T10:00:00.000Z");
    });
});
