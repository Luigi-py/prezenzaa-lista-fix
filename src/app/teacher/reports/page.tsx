"use client";

import { useState, useEffect } from "react";
import { BarChart, Users, Calendar, Download } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { getTeacherReports } from "@/actions/teacher";
import { getSession } from "@/actions/auth";
import Papa from "papaparse";

interface ClassReport {
    classId: string;
    className: string;
    studentsCount: number;
    totalSessions: number;
    averageAttendance: number;
}

export default function ReportsPage() {
    const [reports, setReports] = useState<ClassReport[]>([]);
    const [loading, setLoading] = useState(true);
    const [teacherId, setTeacherId] = useState<string | null>(null);

    useEffect(() => {
        getSession().then(session => {
            if (session && (session.role === 'teacher' || session.role === 'TEACHER')) {
                setTeacherId(session.uid);
            } else {
                setLoading(false);
            }
        });
    }, []);

    useEffect(() => {
        const fetchReports = async () => {
            if (!teacherId) return;
            try {
                const data = await getTeacherReports(teacherId);
                setReports(data);
            } catch (error) {
                console.error("Error fetching reports:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchReports();
    }, [teacherId]);

    const handleExport = (report: ClassReport) => {
        try {
            // Prepare data for CSV
            // In a real scenario, we might want detailed student attendance here
            // For now, we export the summary data of the class
            const data = [
                {
                    "ID da Turma": report.classId,
                    "Nome da Turma": report.className,
                    "Total de Estudantes": report.studentsCount,
                    "Aulas Realizadas": report.totalSessions,
                    "Média de Frequência": `${report.averageAttendance || 0}%`, // Ensure it's populated
                    "Data do Relatório": new Date().toLocaleDateString('pt-BR')
                }
            ];

            const csv = Papa.unparse(data);
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.setAttribute("href", url);
            link.setAttribute("download", `relatorio_${report.className.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (error) {
            console.error("Export failed:", error);
            alert("Erro ao exportar dados. Tente novamente.");
        }
    };

    return (
        <div className="p-8 max-w-7xl mx-auto min-h-screen bg-gray-50">
            <header className="mb-8">
                <h1 className="text-3xl font-bold text-gray-900">Relatórios de Desempenho</h1>
                <p className="text-gray-500">Visão geral da frequência e engajamento das turmas</p>
            </header>

            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[1, 2, 3].map(i => (
                        <Card key={i} className="h-40 animate-pulse bg-gray-200" />
                    ))}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {reports.map((report) => (
                        <Card key={report.classId} className="p-6 hover:shadow-lg transition-shadow">
                            <div className="flex justify-between items-start mb-4">
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900">{report.className}</h3>
                                    <p className="text-sm text-gray-500">ID: {report.classId.substring(0, 8)}...</p>
                                </div>
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                                    <BarChart className="w-6 h-6" />
                                </div>
                            </div>
                            
                            <div className="space-y-4">
                                <div className="flex items-center justify-between text-sm">
                                    <span className="flex items-center text-gray-600">
                                        <Users className="w-4 h-4 mr-2" /> Estudantes
                                    </span>
                                    <span className="font-semibold">{report.studentsCount}</span>
                                </div>
                                <div className="flex items-center justify-between text-sm">
                                    <span className="flex items-center text-gray-600">
                                        <Calendar className="w-4 h-4 mr-2" /> Aulas Realizadas
                                    </span>
                                    <span className="font-semibold">{report.totalSessions}</span>
                                </div>
                                
                                <div className="pt-4 border-t border-gray-100">
                                    <button 
                                        onClick={() => handleExport(report)}
                                        className="w-full flex items-center justify-center px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                                    >
                                        <Download className="w-4 h-4 mr-2" /> Exportar Dados
                                    </button>
                                </div>
                            </div>
                        </Card>
                    ))}
                    
                    {reports.length === 0 && (
                        <div className="col-span-full py-12 text-center text-gray-400 bg-white rounded-xl border border-gray-200">
                            <BarChart className="w-12 h-12 mx-auto mb-3 opacity-20" />
                            <p>Nenhum dado disponível para relatórios.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
