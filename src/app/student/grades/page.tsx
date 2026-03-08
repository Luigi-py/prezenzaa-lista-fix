"use client";

import { useState, useEffect } from "react";
import { GraduationCap, TrendingUp, AlertTriangle, Download, ChevronDown, ChevronUp } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { motion, AnimatePresence } from "framer-motion";

interface Grade {
    id: string;
    subjectId: string;
    subjectName: string;
    value: number;
    weight: number;
    type: string;
    date: string;
}

interface SubjectSummary {
    subjectId: string;
    subjectName: string;
    average: number;
    status: "aprovado" | "reprovado" | "recuperacao" | "cursando";
    grades: Grade[];
    attendance: number;
}

export default function GradesPage() {
    const [summaries, setSummaries] = useState<SubjectSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [expandedSubject, setExpandedSubject] = useState<string | null>(null);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const [gradesRes, attendanceRes] = await Promise.all([
                fetch("/api/v1/student/grades"),
                fetch("/api/v1/student/attendance")
            ]);

            const gradesJson = await gradesRes.json();
            const attendanceJson = await attendanceRes.json();

            const rawGrades: Grade[] = gradesJson.data || [];
            const attendanceData: any[] = attendanceJson.data || [];
            
            // Map attendance by subject name (or ID if available in attendance API)
            // Attendance API returns subject name in "subject" field. Ideally it should return ID too.
            // Let's assume subject name matches for now or we update attendance API to include ID.
            const attendanceMap = new Map(attendanceData.map(a => [a.subject, a.percentage]));

            // Process raw grades into summaries
            const subjectsMap = new Map<string, SubjectSummary>();

            // Initialize from enrolled classes logic if we had list of classes, 
            // but here we rely on grades presence. 
            // Better: fetch classes first? 
            // For now, let's just use grades found.
            
            rawGrades.forEach(grade => {
                if (!subjectsMap.has(grade.subjectId)) {
                    subjectsMap.set(grade.subjectId, {
                        subjectId: grade.subjectId,
                        subjectName: grade.subjectName,
                        average: 0,
                        status: "cursando",
                        grades: [],
                        attendance: attendanceMap.get(grade.subjectName) || 0
                    });
                }
                subjectsMap.get(grade.subjectId)?.grades.push(grade);
            });

            // Calculate averages
            const summariesArray = Array.from(subjectsMap.values()).map(summary => {
                const totalWeight = summary.grades.reduce((acc, g) => acc + g.weight, 0);
                const weightedSum = summary.grades.reduce((acc, g) => acc + (g.value * g.weight), 0);
                const avg = totalWeight > 0 ? weightedSum / totalWeight : 0;
                
                return {
                    ...summary,
                    average: avg,
                    status: avg >= 7 ? "aprovado" : avg >= 5 ? "recuperacao" : "reprovado"
                };
            });

            setSummaries(summariesArray as any);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };
    
    // Calculate global stats
    const globalAverage = summaries.length > 0 
        ? (summaries.reduce((acc, s) => acc + s.average, 0) / summaries.length).toFixed(1) 
        : "0.0";
        
    const riskCount = summaries.filter(s => s.average < 7 || s.attendance < 75).length;
    // Credits logic is complex without backend support, keeping hardcoded or simplifying
    const credits = summaries.length * 4; // Assuming 4 credits per subject

    const getStatusColor = (status: string) => {
        switch (status) {
            case "aprovado": return "text-green-600 bg-green-50 border-green-200";
            case "reprovado": return "text-red-600 bg-red-50 border-red-200";
            case "recuperacao": return "text-yellow-600 bg-yellow-50 border-yellow-200";
            default: return "text-blue-600 bg-blue-50 border-blue-200";
        }
    };

    return (
        <div className="space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Boletim Acadêmico</h1>
                    <p className="text-gray-500">Acompanhe seu desempenho e notas por disciplina.</p>
                </div>
                <button className="flex items-center px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 shadow-sm">
                    <Download className="w-4 h-4 mr-2" /> Exportar PDF
                </button>
            </div>

            {/* Overview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="p-6 border-l-4 border-l-blue-500">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-medium text-gray-500">Média Geral</p>
                            <h3 className="text-3xl font-bold text-gray-900 mt-2">7.8</h3>
                        </div>
                        <div className="p-3 bg-blue-50 rounded-lg text-blue-600">
                            <TrendingUp className="w-6 h-6" />
                        </div>
                    </div>
                    <p className="text-xs text-green-600 mt-2 flex items-center">
                        <span className="font-bold mr-1">+0.5</span> vs. semestre anterior
                    </p>
                </Card>

                <Card className="p-6 border-l-4 border-l-green-500">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-medium text-gray-500">Créditos Cursados</p>
                            <h3 className="text-3xl font-bold text-gray-900 mt-2">24/180</h3>
                        </div>
                        <div className="p-3 bg-green-50 rounded-lg text-green-600">
                            <GraduationCap className="w-6 h-6" />
                        </div>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-1.5 mt-4">
                        <div className="bg-green-500 h-1.5 rounded-full" style={{ width: '13%' }}></div>
                    </div>
                </Card>

                <Card className="p-6 border-l-4 border-l-yellow-500">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-medium text-gray-500">Atenção</p>
                            <h3 className="text-3xl font-bold text-gray-900 mt-2">1</h3>
                        </div>
                        <div className="p-3 bg-yellow-50 rounded-lg text-yellow-600">
                            <AlertTriangle className="w-6 h-6" />
                        </div>
                    </div>
                    <p className="text-xs text-gray-500 mt-2">Disciplina com risco de reprovação</p>
                </Card>
            </div>

            {/* Subjects List */}
            <div className="space-y-4">
                        {summaries.length === 0 ? (
                             <div className="text-center py-12 bg-gray-50 rounded-xl border border-dashed border-gray-200 col-span-3">
                                <GraduationCap className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                                <p className="text-gray-500">Nenhuma nota lançada.</p>
                            </div>
                        ) : summaries.map((summary) => (
                    <Card key={summary.subjectId} className="overflow-hidden transition-shadow hover:shadow-md">
                        <div 
                            className="p-6 flex flex-col md:flex-row items-center justify-between cursor-pointer"
                            onClick={() => setExpandedSubject(expandedSubject === summary.subjectId ? null : summary.subjectId)}
                        >
                            <div className="flex-1">
                                <h3 className="text-lg font-bold text-gray-900">{summary.subjectName}</h3>
                                <p className="text-sm text-gray-500">Presença: {summary.attendance}%</p>
                            </div>

                            <div className="flex items-center gap-6 mt-4 md:mt-0 w-full md:w-auto justify-between md:justify-end">
                                <div className="text-right">
                                    <span className="block text-xs text-gray-500 uppercase font-bold">Média</span>
                                    <span className={`text-2xl font-bold ${
                                        summary.average >= 7 ? 'text-green-600' : 
                                        summary.average >= 5 ? 'text-yellow-600' : 'text-red-600'
                                    }`}>
                                        {summary.average.toFixed(1)}
                                    </span>
                                </div>
                                
                                <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase border ${getStatusColor(summary.status)}`}>
                                    {summary.status}
                                </span>

                                <div className="text-gray-400">
                                    {expandedSubject === summary.subjectId ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                                </div>
                            </div>
                        </div>

                        <AnimatePresence>
                            {expandedSubject === summary.subjectId && (
                                <motion.div 
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    className="bg-gray-50 border-t border-gray-100"
                                >
                                    <div className="p-6">
                                        <h4 className="text-sm font-bold text-gray-700 mb-4 uppercase tracking-wide">Avaliações Detalhadas</h4>
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-sm text-left">
                                                <thead className="text-xs text-gray-500 uppercase bg-gray-100/50">
                                                    <tr>
                                                        <th className="px-4 py-3 rounded-l-lg">Avaliação</th>
                                                        <th className="px-4 py-3">Data</th>
                                                        <th className="px-4 py-3">Peso</th>
                                                        <th className="px-4 py-3 rounded-r-lg text-right">Nota</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-100">
                                                    {summary.grades.map((grade) => (
                                                        <tr key={grade.id} className="hover:bg-white transition-colors">
                                                            <td className="px-4 py-3 font-medium text-gray-900">{grade.type}</td>
                                                            <td className="px-4 py-3 text-gray-500">{new Date(grade.date).toLocaleDateString()}</td>
                                                            <td className="px-4 py-3 text-gray-500">{grade.weight}x</td>
                                                            <td className="px-4 py-3 text-right font-bold text-gray-900">{grade.value.toFixed(1)}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Performance Chart (Simple CSS Bar) */}
                                        <div className="mt-6 pt-6 border-t border-gray-200">
                                            <h4 className="text-sm font-bold text-gray-700 mb-4 uppercase tracking-wide">Progresso</h4>
                                            <div className="flex items-end gap-2 h-32">
                                                {summary.grades.map((grade, i) => (
                                                    <div key={i} className="flex-1 flex flex-col justify-end group relative">
                                                        <div 
                                                            className="w-full bg-blue-200 rounded-t-sm hover:bg-blue-400 transition-colors relative"
                                                            style={{ height: `${(grade.value / 10) * 100}%` }}
                                                        >
                                                            <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10">
                                                                {grade.type}: {grade.value}
                                                            </div>
                                                        </div>
                                                        <span className="text-[10px] text-gray-500 text-center mt-2 truncate">{grade.type}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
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
