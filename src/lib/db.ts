
import Dexie, { Table } from 'dexie';

export interface ClassLocal {
  id: string;
  teacherId: string;
  name: string;
  subject: string;
  period: string;
  year: number;
  studentsCount: number;
  students: any[]; // JSON array of students
  createdAt: string;
  updatedAt?: string;
  syncStatus: 'synced' | 'pending' | 'error';
}

export interface SessionLocal {
  id: string;
  classId: string;
  accessCode: string;
  status: string;
  presentStudents: string[]; // Array of student IDs
  createdAt: string;
  closedAt?: string;
  syncStatus: 'synced' | 'pending' | 'error';
}

export interface AttendanceLocal {
  id?: number; // Auto-increment
  sessionId: string;
  studentId: string;
  timestamp: string;
  syncStatus: 'synced' | 'pending' | 'error';
}

export class PrezenzaaDB extends Dexie {
  classes!: Table<ClassLocal>;
  sessions!: Table<SessionLocal>;
  attendance!: Table<AttendanceLocal>;

  constructor() {
    super('PrezenzaaDB');
    this.version(1).stores({
      classes: 'id, teacherId, name, syncStatus',
      sessions: 'id, classId, status, syncStatus',
      attendance: '++id, sessionId, studentId, syncStatus'
    });
  }
}

export const db = new PrezenzaaDB();
