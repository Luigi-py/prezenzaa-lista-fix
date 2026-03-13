"use client";

import { useState, useEffect } from "react";
import { CheckCircle, XCircle, AlertTriangle, Calendar, ChevronDown, ChevronUp } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { motion, AnimatePresence } from "framer-motion";

interface AttendanceRecord {
    id: string;
    date: string;
    subject: string;
    status: "present" | "absent" | "justified";
    justification?: string;
}

interface AttendanceSummary {
    subject: string;
    totalClasses: number;
    absences: number;
    presences: number; // Added field
    percentage: number;
    status: "ok" | "warning" | "critical";
    history: AttendanceRecord[];
}

export default function AttendancePage() {
    const [summaries, setSummaries] = useState<AttendanceSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
    const [stats, setStats] = useState({
        overallPercentage: 0,
        totalAbsences: 0,
        atRisk: 0
    });

    useEffect(() => {
        fetchAttendance();
    }, []);

    const fetchAttendance = async () => {
        try {
            const res = await fetch("/api/v1/student/attendance");
            if (!res.ok) throw new Error("Falha ao carregar frequência");
            const json = await res.json();
            const data = json.data as AttendanceSummary[];
            setSummaries(data);

            // Calculate Summary Stats
            if (data.length > 0) {
                const totalPresences = data.reduce((acc, curr) => acc + (curr.presences || 0), 0);
                const totalSessions = data.reduce((acc, curr) => acc + (curr.totalClasses || 0), 0);
                const totalAbsences = data.reduce((acc, curr) => acc + curr.absences, 0);
                
                const overall = totalSessions > 0 ? Math.round((totalPresences / totalSessions) * 100) : 100;
                const riskCount = data.filter(s => s.percentage < 75).length;

                setStats({
                    overallPercentage: overall,
                    totalAbsences,
                    atRisk: riskCount
                });
            }
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case "ok": return "text-green-600 bg-green-50 border-green-200";
            case "warning": return "text-yellow-600 bg-yellow-50 border-yellow-200";
            case "critical": return "text-red-600 bg-red-50 border-red-200";
            default: return "text-gray-600 bg-gray-50 border-gray-200";
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Histórico de Frequência</h1>
                    <p className="text-gray-500 dark:text-gray-400">Monitore suas presenças e evite reprovações por falta.</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="p-6 border-l-4 border-l-green-500">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Presença Geral</p>
                            <h3 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-2">{stats.overallPercentage}%</h3>
                        </div>
                        <div className="p-3 bg-green-50 dark:bg-green-900/30 rounded-lg text-green-600 dark:text-green-400">
                            <CheckCircle className="w-6 h-6" />
                        </div>
                    </div>
                </Card>
                
                <Card className="p-6 border-l-4 border-l-red-500">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Total de Faltas</p>
                            <h3 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-2">{stats.totalAbsences}</h3>
                        </div>
                        <div className="p-3 bg-red-50 dark:bg-red-900/30 rounded-lg text-red-600 dark:text-red-400">
                            <XCircle className="w-6 h-6" />
                        </div>
                    </div>
                </Card>

                <Card className="p-6 border-l-4 border-l-yellow-500">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Em Risco</p>
                            <h3 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-2">{stats.atRisk}</h3>
                        </div>
                        <div className="p-3 bg-yellow-50 dark:bg-yellow-900/30 rounded-lg text-yellow-600 dark:text-yellow-400">
                            <AlertTriangle className="w-6 h-6" />
                        </div>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">Disciplinas abaixo de 75%</p>
                </Card>
            </div>

            <div className="space-y-4">
                {summaries.map((summary) => (
                    <Card key={summary.subject} className="overflow-hidden transition-shadow hover:shadow-md">
                        <div 
                            className="p-6 flex flex-col md:flex-row items-center justify-between cursor-pointer"
                            onClick={() => setExpandedSubject(expandedSubject === summary.subject ? null : summary.subject)}
                        >
                            <div className="flex-1">
                                <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">{summary.subject}</h3>
                                <div className="flex items-center text-sm text-gray-500 dark:text-gray-400 mt-1 space-x-4">
                            <span>Aulas: {summary.totalClasses}</span>
                            <span className="text-green-600 font-medium">Presenças: {summary.presences || 0}</span>
                            <span className="text-red-500 font-medium">Faltas: {summary.absences}</span>
                        </div>
                            </div>

                            <div className="flex items-center gap-6 mt-4 md:mt-0 w-full md:w-auto justify-between md:justify-end">
                                <div className="text-right">
                                    <span className="block text-xs text-gray-500 dark:text-gray-400 uppercase font-bold">Frequência</span>
                                    <span className={`text-2xl font-bold ${
                                        summary.percentage >= 75 ? 'text-green-600' : 'text-red-600'
                                    }`}>
                                        {summary.percentage}%
                                    </span>
                                </div>
                                
                                {summary.percentage < 75 && (
                                    <div className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-bold flex items-center">
                                        <AlertTriangle className="w-3 h-3 mr-1" /> REPROVADO
                                    </div>
                                )}

                                <div className="text-gray-400">
                                    {expandedSubject === summary.subject ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                                </div>
                            </div>
                        </div>

                        <AnimatePresence>
                            {expandedSubject === summary.subject && (
                                <motion.div 
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    className="bg-gray-50 dark:bg-gray-800/50 border-t border-gray-100 dark:border-gray-700"
                                >
                                    <div className="p-6">
                                        <h4 className="text-sm font-bold text-gray-700 dark:text-gray-300 mb-4 uppercase tracking-wide">Registro Diário</h4>
                                        
                                        {summary.history.length === 0 ? (
                                            <p className="text-sm text-gray-500 dark:text-gray-400 italic">Sem registros detalhados.</p>
                                        ) : (
                                            <div className="space-y-2">
                                                {summary.history.map((record) => (
                                                    <div key={record.id} className="flex items-center justify-between p-3 bg-white dark:bg-gray-900 rounded-lg border border-gray-100 dark:border-gray-700">
                                                        <div className="flex items-center">
                                                            <Calendar className="w-4 h-4 text-gray-400 dark:text-gray-500 mr-3" />
                                                            <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{new Date(record.date).toLocaleDateString()}</span>
                                                        </div>
                                                        
                                                        <span className={`text-xs font-bold px-2 py-1 rounded-full uppercase ${
                                                            record.status === 'present' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' :
                                                            record.status === 'justified' ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400' : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
                                                        }`}>
                                                            {record.status === 'present' ? 'Presente' : record.status === 'justified' ? 'Justificado' : 'Falta'}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </Card>
                ))}
            </div>
        </div>
    );
}
