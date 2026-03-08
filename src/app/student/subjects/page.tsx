"use client";

import { useState, useEffect } from "react";
import { Search, Filter, BookOpen, User, Clock, AlertCircle, X, GraduationCap, MapPin } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { motion, AnimatePresence } from "framer-motion";

interface Subject {
    id: string;
    name: string;
    teacherId: string;
    teacherName: string;
    schedule: string;
    status: "active" | "archived";
    studentsCount: number;
}

interface Syllabus {
    content: string;
    objectives: string;
    bibliographyBasic: string;
    bibliographyComplementary: string;
}

interface SubjectDetails extends Subject {
    description: string;
    room: string;
    syllabus: Syllabus;
}

export default function SubjectsPage() {
    const [subjects, setSubjects] = useState<Subject[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [searchTerm, setSearchTerm] = useState("");
    const [filterStatus, setFilterStatus] = useState<"all" | "active" | "archived">("all");
    
    // Details Modal State
    const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
    const [details, setDetails] = useState<SubjectDetails | null>(null);
    const [loadingDetails, setLoadingDetails] = useState(false);

    useEffect(() => {
        fetchSubjects();
    }, []);

    const fetchSubjects = async () => {
        try {
            const res = await fetch("/api/v1/student/subjects");
            if (!res.ok) throw new Error("Falha ao carregar disciplinas");
            const json = await res.json();
            setSubjects(json.data);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const fetchDetails = async (id: string) => {
        setSelectedSubjectId(id);
        setLoadingDetails(true);
        setDetails(null);
        try {
            const res = await fetch(`/api/v1/student/subjects/${id}`);
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.message || "Falha ao carregar detalhes");
            }
            const data = await res.json();
            
            // Validate and sanitize data to prevent rendering errors
            setDetails({
                ...data,
                syllabus: data.syllabus || {
                    content: "Não informado",
                    objectives: "Não informado",
                    bibliographyBasic: "Não informada",
                    bibliographyComplementary: "Não informada"
                },
                description: data.description || "Sem descrição disponível.",
                room: data.room || "N/A"
            });
        } catch (error) {
            console.error(error);
            // Don't clear details immediately to allow retry or keep partial data if needed
            // But here we want to show error state inside modal if it fails
            // setDetails(null) is already called at start
        } finally {
            setLoadingDetails(false);
        }
    };

    // Real-time Sync for Description
    useEffect(() => {
        if (!selectedSubjectId) return;

        // Polling interval (3 seconds) to simulate real-time
        const interval = setInterval(async () => {
            try {
                const res = await fetch(`/api/v1/student/subjects/${selectedSubjectId}`);
                if (res.ok) {
                    const data = await res.json();
                    setDetails(prev => {
                        if (!prev) return prev;
                        // Only update if description changed to avoid re-renders if possible
                        if (prev.description !== data.description) {
                            return { 
                                ...prev, 
                                description: data.description,
                                // Also sync syllabus if needed, as it is part of description context usually
                                syllabus: data.syllabus || prev.syllabus
                            };
                        }
                        return prev;
                    });
                }
            } catch (err) {
                console.error("Sync error:", err);
            }
        }, 3000);

        return () => clearInterval(interval);
    }, [selectedSubjectId]);

    const filteredSubjects = subjects.filter(sub => {
        const matchesSearch = sub.name.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesFilter = filterStatus === "all" || sub.status === filterStatus;
        return matchesSearch && matchesFilter;
    });

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Minhas Disciplinas</h1>
                    <p className="text-gray-500">Gerencie suas matrículas e acompanhe o cronograma.</p>
                </div>
                
                <div className="flex gap-2">
                    <select 
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value as any)}
                        className="bg-white border border-gray-200 text-gray-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2.5"
                    >
                        <option value="all">Todos os Status</option>
                        <option value="active">Em Curso</option>
                        <option value="archived">Arquivadas</option>
                    </select>
                </div>
            </div>

            <div className="relative">
                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                    <Search className="w-5 h-5 text-gray-400" />
                </div>
                <Input 
                    type="text" 
                    placeholder="Buscar disciplina..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                />
            </div>

            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="h-48 bg-gray-100 rounded-xl animate-pulse"></div>
                    ))}
                </div>
            ) : error ? (
                <div className="text-center py-12 bg-red-50 rounded-xl border border-red-100">
                    <AlertCircle className="w-12 h-12 mx-auto text-red-400 mb-2" />
                    <p className="text-red-600">{error}</p>
                    <button onClick={fetchSubjects} className="mt-4 text-blue-600 hover:underline">Tentar novamente</button>
                </div>
            ) : filteredSubjects.length === 0 ? (
                <div className="text-center py-12 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                    <BookOpen className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                    <p className="text-gray-500">Nenhuma disciplina encontrada.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredSubjects.map((subject, index) => (
                        <motion.div
                            key={subject.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.1 }}
                        >
                            <Card className="h-full hover:shadow-md transition-shadow border-l-4 border-l-blue-500 overflow-hidden flex flex-col">
                                <div className="p-5 space-y-4 flex-1">
                                    <div className="flex justify-between items-start">
                                        <div className="p-2 bg-blue-50 rounded-lg text-blue-600">
                                            <BookOpen className="w-6 h-6" />
                                        </div>
                                        <span className={`px-2 py-1 text-xs font-bold rounded-full ${
                                            subject.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                                        }`}>
                                            {subject.status === 'active' ? 'Em Curso' : 'Arquivado'}
                                        </span>
                                    </div>
                                    
                                    <div>
                                        <h3 className="font-bold text-lg text-gray-900 line-clamp-1">{subject.name}</h3>
                                        <p className="text-sm text-gray-500">ID: {subject.id}</p>
                                    </div>

                                    <div className="space-y-2 pt-2 border-t border-gray-100">
                                        <div className="flex items-center text-[14px] text-[#666666] group relative cursor-help w-fit">
                                            <User className="w-4 h-4 mr-2 text-gray-400" />
                                            <span className="truncate max-w-[200px]">
                                                {subject.teacherName.startsWith("Professor") ? subject.teacherName : `Professor: ${subject.teacherName}`}
                                            </span>
                                            
                                            {/* Tooltip */}
                                            <div className="absolute bottom-full left-0 mb-2 hidden group-hover:block bg-gray-800 text-white text-xs rounded py-1 px-2 z-10 whitespace-nowrap shadow-lg">
                                                {subject.teacherName.startsWith("Professor") ? subject.teacherName : `Professor Responsável: ${subject.teacherName}`}
                                                <div className="absolute top-full left-4 -mt-1 border-4 border-transparent border-t-gray-800"></div>
                                            </div>
                                        </div>
                                        <div className="flex items-center text-sm text-gray-600">
                                            <Clock className="w-4 h-4 mr-2 text-gray-400" />
                                            {subject.schedule === "não cadastrado" ? (
                                                <span className="text-red-500 italic">Horário não cadastrado</span>
                                            ) : (
                                                subject.schedule
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="p-5 pt-0 mt-auto">
                                    <button 
                                        onClick={() => fetchDetails(subject.id)}
                                        className="w-full py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                                    >
                                        Ver Detalhes
                                    </button>
                                </div>
                            </Card>
                        </motion.div>
                    ))}
                </div>
            )}

            {/* DETAILS MODAL */}
            <AnimatePresence>
                {selectedSubjectId && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
                        >
                            <div className="p-6 border-b flex justify-between items-center bg-gray-50">
                                <h2 className="text-xl font-bold text-gray-900">Detalhes da Disciplina</h2>
                                <button onClick={() => setSelectedSubjectId(null)} className="text-gray-400 hover:text-gray-600">
                                    <X className="w-6 h-6" />
                                </button>
                            </div>

                            <div className="p-6 overflow-y-auto custom-scrollbar">
                                {loadingDetails ? (
                                    <div className="flex justify-center py-12">
                                        <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
                                    </div>
                                ) : !details ? (
                                    <div className="text-center py-8 text-red-500">
                                        Erro ao carregar detalhes. Tente novamente.
                                    </div>
                                ) : (
                                    <div className="space-y-6">
                                        {/* Header Info */}
                                        <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
                                            <h3 className="text-lg font-bold text-blue-900 mb-1">{details.name}</h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-blue-800">
                                                <div className="flex items-center">
                                                    <User className="w-4 h-4 mr-2 opacity-70" /> {details.teacherName}
                                                </div>
                                                <div className="flex items-center">
                                                    <Clock className="w-4 h-4 mr-2 opacity-70" /> {details.schedule}
                                                </div>
                                                <div className="flex items-center">
                                                    <MapPin className="w-4 h-4 mr-2 opacity-70" /> {details.room}
                                                </div>
                                                <div className="flex items-center">
                                                    <GraduationCap className="w-4 h-4 mr-2 opacity-70" /> ID: {details.id}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Description */}
                                        <div>
                                            <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-2 border-b pb-1">Descrição</h4>
                                            <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{details.description}</p>
                                        </div>

                                        {/* Syllabus */}
                                        <div>
                                            <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-2 border-b pb-1">Conteúdo Programático</h4>
                                            <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
                                                {details.syllabus?.content || "Conteúdo não informado."}
                                            </p>
                                        </div>

                                        <div>
                                            <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-2 border-b pb-1">Objetivos</h4>
                                            <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
                                                {details.syllabus?.objectives || "Objetivos não informados."}
                                            </p>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div>
                                                <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-2 border-b pb-1">Bibliografia Básica</h4>
                                                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                                                    {details.syllabus?.bibliographyBasic || "Não informada."}
                                                </p>
                                            </div>
                                            <div>
                                                <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-2 border-b pb-1">Bibliografia Complementar</h4>
                                                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                                                    {details.syllabus?.bibliographyComplementary || "Não informada."}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                            
                            <div className="p-4 border-t bg-gray-50 flex justify-end">
                                <button 
                                    onClick={() => setSelectedSubjectId(null)}
                                    className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 font-medium"
                                >
                                    Fechar
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
