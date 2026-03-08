import { importStudentsFromCSV, addStudentToClass } from "./teacher";
import { db, auth } from "@/lib/firebase-admin";

// Mock das dependências externas
jest.mock("@/lib/firebase-admin", () => ({
    db: {
        collection: jest.fn().mockReturnThis(),
        doc: jest.fn().mockReturnThis(),
        get: jest.fn(),
        add: jest.fn(),
        update: jest.fn(),
        where: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        runTransaction: jest.fn((callback) => callback({
            get: jest.fn(),
            set: jest.fn(),
            update: jest.fn()
        }))
    },
    auth: {
        getUserByEmail: jest.fn(),
        createUser: jest.fn()
    }
}));

describe("Sistema de Cadastro de Alunos", () => {
    
    test("Deve cadastrar aluno com email (Fluxo Padrão)", async () => {
        const student = {
            name: "João Silva",
            matricula: "2026100",
            email: "joao@example.com"
        };

        // Mock para auth.getUserByEmail lançar erro (usuário não existe)
        (auth.getUserByEmail as jest.Mock).mockRejectedValue({ code: 'auth/user-not-found' });
        (auth.createUser as jest.Mock).mockResolvedValue({ uid: "uid-123" });

        // Mock para transação
        const transactionMock = {
            get: jest.fn().mockResolvedValue({ 
                exists: true, 
                data: () => ({ students: [] }) 
            }),
            set: jest.fn(),
            update: jest.fn()
        };
        (db.runTransaction as jest.Mock).mockImplementation(async (cb) => await cb(transactionMock));

        const result = await addStudentToClass("class-123", student);
        
        expect(result.success).toBe(true);
        expect(auth.createUser).toHaveBeenCalledWith(expect.objectContaining({ email: student.email }));
        expect(transactionMock.set).toHaveBeenCalledWith(
            expect.anything(), 
            expect.objectContaining({ status: "ACTIVE" }), 
            expect.anything()
        );
    });

    test("Deve cadastrar aluno SEM email (Fluxo Pendente)", async () => {
        const student = {
            name: "Maria Souza",
            matricula: "2026101",
            email: "" // Email vazio
        };

        // Mock para verificar se matrícula já existe (retorna vazio)
        const queryMock = {
            get: jest.fn().mockResolvedValue({ empty: true })
        };
        (db.collection as jest.Mock).mockReturnValue({
            where: jest.fn().mockReturnThis(),
            limit: jest.fn().mockReturnValue(queryMock),
            doc: jest.fn().mockReturnValue({ id: "doc-auto-id" }) // Mock docRef
        });

        // Mock para transação
        const transactionMock = {
            get: jest.fn().mockResolvedValue({ 
                exists: true, 
                data: () => ({ students: [] }) 
            }),
            set: jest.fn(),
            update: jest.fn()
        };
        (db.runTransaction as jest.Mock).mockImplementation(async (cb) => await cb(transactionMock));

        const result = await addStudentToClass("class-123", student);
        
        expect(result.success).toBe(true);
        expect(auth.createUser).not.toHaveBeenCalled(); // Não deve criar Auth User
        expect(transactionMock.set).toHaveBeenCalledWith(
            expect.anything(), 
            expect.objectContaining({ 
                status: "PENDING_CLAIM",
                email: null,
                uid: null 
            }), 
            expect.anything()
        );
    });
});
