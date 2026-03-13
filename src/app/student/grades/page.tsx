"use client";

import { useState, useEffect } from "react";
import { GraduationCap, TrendingUp, AlertTriangle, Download, ChevronDown, ChevronUp, Info } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { motion, AnimatePresence } from "framer-motion";
import * as Tooltip from '@radix-ui/react-tooltip';

interface Grade {
    id: string;
    subjectId: string;
    subjectName: string;
    value: number;
    weight: number;
    type: string;
    date: string;
    observation?: string; // Added observation
    term?: string; // Added term
}

interface SubjectSummary {
    subjectId: string;
    subjectName: string;
    teacherName: string; 
    average: number;
    status: "aprovado" | "reprovado" | "recuperacao" | "cursando";
    grades: Grade[];
    attendance: number;
    absences: number; 
    totalClasses: number; 
    isConcluded: boolean; // Added isConcluded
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
            // Fetch comprehensive data
            const res = await fetch("/api/v1/student/grades-full"); // New dedicated endpoint
            if (!res.ok) throw new Error("Failed to fetch grades");
            
            const json = await res.json();
            setSummaries(json.data);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };
    
    // ... (rest of logic)

    const getStatusColor = (status: string) => {
        switch (status) {
            case "aprovado": return "text-green-700 bg-green-100 border-green-200";
            case "reprovado": return "text-red-700 bg-red-100 border-red-200";
            case "recuperacao": return "text-yellow-700 bg-yellow-100 border-yellow-200";
            default: return "text-blue-700 bg-blue-100 border-blue-200";
        }
    };

    if (loading) {
        return (
            <div className="space-y-6 animate-pulse">
                <div className="h-8 bg-gray-200 rounded w-1/3"></div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {[1, 2, 3].map(i => <div key={i} className="h-32 bg-gray-200 rounded-xl"></div>)}
                </div>
                <div className="space-y-4">
                    {[1, 2, 3].map(i => <div key={i} className="h-24 bg-gray-200 rounded-xl"></div>)}
                </div>
            </div>
        );
    }

    // Calculate global stats
    const globalAverage = summaries.length > 0 
        ? (summaries.reduce((acc, s) => acc + s.average, 0) / summaries.length).toFixed(1) 
        : "0.0";
        
    const riskCount = summaries.filter(s => s.average < 6 || s.attendance < 75).length;
    const totalCredits = summaries.length * 4; 

    return (
        <Tooltip.Provider>
        <div className="space-y-8 p-4 md:p-0">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Boletim Acadêmico</h1>
                    <p className="text-gray-500 dark:text-gray-400">Acompanhe seu desempenho detalhado por disciplina.</p>
                </div>
                <button className="flex items-center px-4 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 shadow-sm transition-colors">
                    <Download className="w-4 h-4 mr-2" /> Exportar PDF
                </button>
            </div>

            {/* Overview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="p-6 border-l-4 border-l-blue-500 shadow-sm">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Média Geral</p>
                            <h3 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-2">{globalAverage}</h3>
                        </div>
                        <div className="p-3 bg-blue-50 dark:bg-blue-900/30 rounded-lg text-blue-600 dark:text-blue-400">
                            <TrendingUp className="w-6 h-6" />
                        </div>
                    </div>
                </Card>

                <Card className="p-6 border-l-4 border-l-green-500 shadow-sm">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Créditos</p>
                            <h3 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-2">{totalCredits}</h3>
                        </div>
                        <div className="p-3 bg-green-50 dark:bg-green-900/30 rounded-lg text-green-600 dark:text-green-400">
                            <GraduationCap className="w-6 h-6" />
                        </div>
                    </div>
                </Card>

                <Card className={`p-6 border-l-4 shadow-sm ${riskCount > 0 ? 'border-l-red-500' : 'border-l-gray-300'}`}>
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Atenção</p>
                            <h3 className={`text-3xl font-bold mt-2 ${riskCount > 0 ? 'text-red-600' : 'text-gray-900 dark:text-gray-100'}`}>{riskCount}</h3>
                        </div>
                        <div className={`p-3 rounded-lg ${riskCount > 0 ? 'bg-red-50 dark:bg-red-900/30 text-red-600' : 'bg-gray-100 dark:bg-gray-700 text-gray-400'}`}>
                            <AlertTriangle className="w-6 h-6" />
                        </div>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">{riskCount > 0 ? "Disciplinas em risco" : "Situação regular"}</p>
                </Card>
            </div>

            {/* Subjects List */}
            <div className="space-y-4">
                {summaries.length === 0 ? (
                        <div className="text-center py-16 bg-white dark:bg-gray-900 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 shadow-sm">
                        <GraduationCap className="w-12 h-12 mx-auto text-gray-400 mb-3" />
                        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100">Nenhuma nota disponível</h3>
                        <p className="text-gray-500 dark:text-gray-400">As notas serão exibidas aqui assim que forem lançadas.</p>
                    </div>
                ) : summaries.map((summary) => (
                    <Card key={summary.subjectId} className="overflow-hidden transition-all hover:shadow-md border border-gray-200">
                        <div 
                            className="p-6 flex flex-col md:flex-row items-center justify-between cursor-pointer group"
                            onClick={() => setExpandedSubject(expandedSubject === summary.subjectId ? null : summary.subjectId)}
                            role="button"
                            aria-expanded={expandedSubject === summary.subjectId}
                            tabIndex={0}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setExpandedSubject(expandedSubject === summary.subjectId ? null : summary.subjectId) }}
                        >
                            <div className="flex-1 w-full md:w-auto">
                                <div className="flex items-center gap-3">
                                    <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">{summary.subjectName}</h3>
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${!summary.isConcluded ? 'text-blue-700 bg-blue-100 border-blue-200' : getStatusColor(summary.status)}`}>
                                        {summary.isConcluded ? summary.status : "Cursando"}
                                    </span>
                                </div>
                                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-2">
                                    <span>Prof. {summary.teacherName || "Não informado"}</span>
                                    <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
                                    <span className={`${summary.attendance < 75 ? 'text-red-600 font-medium' : ''}`}>Freq: {summary.attendance}%</span>
                                </p>
                            </div>

                            <div className="flex items-center gap-6 mt-4 md:mt-0 w-full md:w-auto justify-between md:justify-end">
                                <div className="text-right">
                                    <span className="block text-xs text-gray-500 dark:text-gray-400 uppercase font-bold tracking-wider">Média Final</span>
                                    <span className={`text-2xl font-bold ${
                                        summary.average >= 6 ? 'text-gray-900 dark:text-gray-100' : 'text-red-600'
                                    }`}>
                                        {summary.average.toFixed(1)}
                                    </span>
                                </div>

                                <div className="text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300 transition-colors p-2 bg-gray-50 dark:bg-gray-800 rounded-full">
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
                                    className="bg-gray-50/50 dark:bg-gray-800/50 border-t border-gray-200 dark:border-gray-700"
                                >
                                    <div className="p-6">
                                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                                            <div className="lg:col-span-2">
                                                <h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4">Detalhamento das Avaliações</h4>
                                                
                                                {summary.grades.length === 0 ? (
                                                    <p className="text-sm text-gray-500 dark:text-gray-400 italic">Nenhuma avaliação registrada.</p>
                                                ) : (
                                                    <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-sm">
                                                        <table className="w-full text-sm text-left">
                                                            <thead className="text-xs text-gray-500 dark:text-gray-400 uppercase bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                                                                <tr>
                                                                    <th className="px-4 py-3 font-semibold">Avaliação</th>
                                                                    <th className="px-4 py-3 font-semibold">Bimestre</th>
                                                                    <th className="px-4 py-3 font-semibold">Data</th>
                                                                    <th className="px-4 py-3 font-semibold text-center">Peso</th>
                                                                    <th className="px-4 py-3 font-semibold text-right">Nota</th>
                                                                    <th className="px-4 py-3 font-semibold text-center w-10">Obs</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                                                                {summary.grades.map((grade) => (
                                                                    <tr key={grade.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/50 transition-colors">
                                                                        <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">{grade.type}</td>
                                                                        <td className="px-4 py-3 text-gray-500 dark:text-gray-400">{grade.term || "-"}</td>
                                                                        <td className="px-4 py-3 text-gray-500 dark:text-gray-400">{new Date(grade.date).toLocaleDateString()}</td>
                                                                        <td className="px-4 py-3 text-gray-500 dark:text-gray-400 text-center">{grade.weight}</td>
                                                                        <td className={`px-4 py-3 text-right font-bold ${grade.value >= 6 ? 'text-gray-900 dark:text-gray-100' : 'text-red-600'}`}>
                                                                            {grade.value.toFixed(1)}
                                                                        </td>
                                                                        <td className="px-4 py-3 text-center">
                                                                            {grade.observation && (
                                                                                <Tooltip.Root>
                                                                                    <Tooltip.Trigger asChild>
                                                                                        <button className="text-gray-400 dark:text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                                                                                            <Info className="w-4 h-4" />
                                                                                        </button>
                                                                                    </Tooltip.Trigger>
                                                                                    <Tooltip.Portal>
                                                                                        <Tooltip.Content className="bg-gray-900 text-white text-xs px-3 py-2 rounded shadow-lg max-w-xs z-50" sideOffset={5}>
                                                                                            {grade.observation}
                                                                                            <Tooltip.Arrow className="fill-gray-900" />
                                                                                        </Tooltip.Content>
                                                                                    </Tooltip.Portal>
                                                                                </Tooltip.Root>
                                                                            )}
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                )}
                                            </div>

                                            <div>
                                                <h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4">Resumo da Disciplina</h4>
                                                <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm space-y-4">
                                                    <div>
                                                        <span className="text-xs text-gray-500 dark:text-gray-400 block">Total de Aulas</span>
                                                        <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{summary.totalClasses}</span>
                                                    </div>
                                                    <div>
                                                        <span className="text-xs text-gray-500 dark:text-gray-400 block">Faltas</span>
                                                        <span className={`text-sm font-medium ${summary.absences > (summary.totalClasses * 0.25) ? 'text-red-600' : 'text-gray-900 dark:text-gray-100'}`}>
                                                            {summary.absences}
                                                        </span>
                                                    </div>
                                                    <div>
                                                        <span className="text-xs text-gray-500 dark:text-gray-400 block">Situação</span>
                                                        <span className={`text-sm font-bold uppercase ${
                                                            !summary.isConcluded ? 'text-blue-600' :
                                                            summary.status === 'aprovado' ? 'text-green-600' : 
                                                            summary.status === 'reprovado' ? 'text-red-600' : 'text-yellow-600'
                                                        }`}>
                                                            {summary.isConcluded ? summary.status : "Cursando"}
                                                        </span>
                                                    </div>
                                                </div>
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
        </Tooltip.Provider>
    );
}
