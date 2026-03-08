import { getStudentData, getStudentMaterials } from "./student";
import { db } from "@/lib/firebase-admin";

// Mock db
jest.mock("@/lib/firebase-admin", () => ({
    db: {
        collection: jest.fn().mockReturnThis(),
        doc: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        get: jest.fn(),
    }
}));

describe("Student Dashboard Actions", () => {
    
    test("getStudentData should return enhanced profile info", async () => {
        const mockUser = {
            name: "Leonardo Alves",
            matricula: "2026001",
            email: "leonardo@grupoalves.net",
            course: "Engenharia de Software",
            period: "3º Período",
            profilePhoto: "https://example.com/photo.jpg",
            gamification: { xp: 100, badges: [] }
        };

        // Mock User Doc
        (db.collection("users").doc("uid-123").get as jest.Mock).mockResolvedValue({
            exists: true,
            data: () => mockUser
        });

        // Mock Attendance (Empty for simplicity)
        (db.collection("attendance").where("studentId", "==", "uid-123").orderBy("timestamp", "desc").limit(5).get as jest.Mock).mockResolvedValue({
            docs: []
        });

        const data = await getStudentData("uid-123");
        
        expect(data).toBeDefined();
        expect(data?.name).toBe("Leonardo Alves");
        expect(data?.course).toBe("Engenharia de Software");
        expect(data?.period).toBe("3º Período");
        expect(data?.profilePhoto).toBe("https://example.com/photo.jpg");
    });

    test("getStudentData should return default values if missing", async () => {
        const mockUser = {
            name: "Novo Aluno",
            // Missing course, period, photo
        };

        (db.collection("users").doc("uid-new").get as jest.Mock).mockResolvedValue({
            exists: true,
            data: () => mockUser
        });

        (db.collection("attendance").where as jest.Mock).mockReturnThis();

        const data = await getStudentData("uid-new");
        
        expect(data?.course).toBe("Curso não definido");
        expect(data?.period).toBe("1º Período");
        expect(data?.profilePhoto).toBeNull();
    });
});
