
import { generateAttendanceReport } from './audit';

describe('Audit Report Generation', () => {
    test('should generate report correctly for a valid session', async () => {
        const session = {
            id: 'sess-123',
            createdAt: new Date('2026-03-10T10:00:00Z'),
            status: 'CLOSED',
            presentStudents: ['stu-1', 'stu-2']
        };

        const classData = {
            name: 'Mathematics 101',
            className: 'Math 101'
        };

        const teacherData = {
            name: 'Prof. Snape',
            email: 'snape@hogwarts.edu'
        };

        const attendanceRecords = [
            {
                studentId: 'stu-1',
                studentName: 'Harry Potter',
                studentMatricula: 'HP001',
                timestamp: new Date('2026-03-10T10:05:00Z'),
                ip: '192.168.1.1'
            },
            {
                studentId: 'stu-3', // Not in presentStudents list (divergence)
                studentName: 'Draco Malfoy',
                studentMatricula: 'DM002',
                timestamp: new Date('2026-03-10T10:10:00Z'),
                ip: '192.168.1.2'
            }
        ];

        const report = await generateAttendanceReport(session, classData, teacherData, attendanceRecords);

        expect(report).toContain('RELATÓRIO DE AUDITORIA DE PRESENÇA');
        expect(report).toContain('Mathematics 101');
        expect(report).toContain('Prof. Snape');
        expect(report).toContain('sess-123');
        
        // Check for student entries
        expect(report).toContain('HP001');
        expect(report).toContain('Harry Potter');
        expect(report).toContain('CONFIRMADO');

        expect(report).toContain('DM002');
        expect(report).toContain('Draco Malfoy');
        expect(report).toContain('DIVERGENTE'); // Should be marked as divergent

        // Check counts
        expect(report).toContain('Total de Registros no Telão: 2');
        expect(report).toContain('Total Oficialmente Computado: 2');
    });

    test('should handle empty attendance records', async () => {
        const session = {
            id: 'sess-empty',
            createdAt: new Date(),
            status: 'CLOSED',
            presentStudents: []
        };
        const classData = { name: 'Empty Class' };
        const teacherData = { name: 'Teacher' };
        
        const report = await generateAttendanceReport(session, classData, teacherData, []);

        expect(report).toContain('Nenhum registro de presença encontrado');
        expect(report).toContain('Total de Registros no Telão: 0');
    });
});
