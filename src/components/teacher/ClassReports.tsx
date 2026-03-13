"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { BarChart2, Download, FileText, Plus, Save, Filter, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { 
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    BarChart, Bar
} from "recharts";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

interface ClassReportsProps {
    classId: string;
}

interface ExportSession {
    id: string;
    date: string;
    presentStudents: string[];
    presentCount?: number;
    resolvedPresentStudents?: ResolvedPresentStudent[];
}

interface ResolvedPresentStudent {
    id: string;
    name?: string;
    matricula?: string;
}

interface ReportStudent {
    uid?: string;
    matricula?: string;
    name?: string;
    present?: number;
    absent?: number;
    percentage?: number;
    status?: string;
    isActive?: boolean;
}

interface ReportData {
    className?: string;
    exportSessions?: ExportSession[];
    studentStats?: ReportStudent[];
    activities?: unknown[];
    warnings?: string[];
    classOverview?: {
        averageAttendance?: number;
        totalSessionsOccurred?: number;
        totalStudents?: number;
    };
    meta?: {
        syncTriggered?: boolean;
        dataSource?: string;
    };
}

export default function ClassReports({ classId }: ClassReportsProps) {
    const [activeSubTab, setActiveSubTab] = useState<"attendance" | "grades">("attendance");
    const [period, setPeriod] = useState("all");
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<ReportData | null>(null);
    const [exportMode, setExportMode] = useState<"general" | "day">("general");
    const [selectedExportSessionId, setSelectedExportSessionId] = useState("");
    const [pdfListType, setPdfListType] = useState<"present" | "complete" | "absent">("present");
    
    // Grades State
    const [activities, setActivities] = useState([]);
    const [isNewActivityModalOpen, setIsNewActivityModalOpen] = useState(false);
    const [newActivity, setNewActivity] = useState({ title: "", weight: 1, date: new Date().toISOString().split('T')[0], maxScore: 10 });
    const [expandedActivity, setExpandedActivity] = useState<string | null>(null);
    const [gradesBuffer, setGradesBuffer] = useState<Record<string, Record<string, string>>>({}); // { activityId: { studentId: score } }
    const [savingGrades, setSavingGrades] = useState(false);

    const exportSessions = useMemo(() => {
        return ((data?.exportSessions || []) as ExportSession[])
            .slice()
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [data?.exportSessions]);

    const studentStats = useMemo(() => {
        return (data?.studentStats || []) as ReportStudent[];
    }, [data?.studentStats]);

    const className = data?.className || "Turma";

    const getStudentIdentifiers = useCallback((student: Pick<ReportStudent, "uid" | "matricula">) => {
        return [student.uid, student.matricula].filter((value): value is string => Boolean(value));
    }, []);

    const getPresentStudentsForSession = useCallback((session?: ExportSession) => {
        if (!session) return [] as ResolvedPresentStudent[];

        if (session.resolvedPresentStudents && session.resolvedPresentStudents.length > 0) {
            return session.resolvedPresentStudents;
        }

        return studentStats
            .filter(student =>
                getStudentIdentifiers(student).some(identifier => session.presentStudents.includes(identifier))
            )
            .map((student, index) => ({
                id: student.uid || student.matricula || `student-${index}`,
                name: student.name,
                matricula: student.matricula,
            }));
    }, [getStudentIdentifiers, studentStats]);

    const getPresentCountForSession = useCallback((session?: ExportSession) => {
        if (!session) return 0;
        if (typeof session.presentCount === "number") return session.presentCount;
        if (session.resolvedPresentStudents) return session.resolvedPresentStudents.length;
        return getPresentStudentsForSession(session).length;
    }, [getPresentStudentsForSession]);

    const getAbsentStudentsForSession = useCallback((session?: ExportSession): ReportStudent[] => {
        if (!session) return [];
        const presentStudents = getPresentStudentsForSession(session);
        const presentIds = new Set(presentStudents.map(s => s.id).filter(Boolean));
        const presentMatriculas = new Set(presentStudents.map(s => s.matricula).filter((m): m is string => Boolean(m)));
        return studentStats.filter(student => {
            const studentId = student.uid || student.matricula;
            return !presentIds.has(studentId || "") && !presentMatriculas.has(student.matricula || "");
        });
    }, [getPresentStudentsForSession, studentStats]);

    useEffect(() => {
        if (exportSessions.length === 0) {
            setSelectedExportSessionId("");
            return;
        }

        const stillExists = exportSessions.some(session => session.id === selectedExportSessionId);
        if (!selectedExportSessionId || !stillExists) {
            setSelectedExportSessionId(exportSessions[exportSessions.length - 1].id);
        }
    }, [exportSessions, selectedExportSessionId]);

    const fetchReportData = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch(`/api/v1/classes/${classId}/reports?period=${period}`);

            if (!res.ok) {
                const errorBody = await res.json().catch(() => null);
                const msg = errorBody?.message || `Erro HTTP ${res.status}`;
                console.error("Erro na API de relatórios:", msg);
                alert(`Erro ao carregar relatórios: ${msg}`);
                return;
            }

            const json = await res.json();

            // Verificar se há avisos na resposta (backend retorna meta.syncTriggered)
            if (json.meta?.syncTriggered) {
                console.warn("⚠️ Sync foi acionado pelo servidor — dados podem estar sendo recalculados.");
            }

            setData(json);
            setActivities(json.activities || []);
        } catch (error) {
            console.error("Error fetching report data:", error);
            alert("Erro ao carregar dados do relatório. Verifique sua conexão e tente novamente.");
        } finally {
            setLoading(false);
        }
    }, [classId, period]);

    useEffect(() => {
        fetchReportData();
    }, [fetchReportData]);

    const handleCreateActivity = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await fetch(`/api/v1/classes/${classId}/grades`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(newActivity)
            });
            
            if (res.ok) {
                alert("Atividade criada com sucesso!");
                setIsNewActivityModalOpen(false);
                fetchReportData(); // Refresh
            } else {
                alert("Erro ao criar atividade.");
            }
        } catch (error) {
            console.error(error);
        }
    };

    const handleGradeChange = (activityId: string, studentId: string, value: string) => {
        setGradesBuffer(prev => ({
            ...prev,
            [activityId]: {
                ...(prev[activityId] || {}),
                [studentId]: value
            }
        }));
    };

    const handleSaveBatchGrades = async (activityId: string) => {
        const changes = gradesBuffer[activityId];
        if (!changes) return;

        setSavingGrades(true);
        try {
            const gradesPayload = Object.entries(changes).map(([studentId, score]) => ({
                studentId,
                score: Number(score),
            }));

            const res = await fetch(`/api/v1/classes/${classId}/grades/batch`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    activityId,
                    grades: gradesPayload
                })
            });

            if (res.ok) {
                alert("Notas salvas com sucesso!");
                setGradesBuffer(prev => {
                    const newState = { ...prev };
                    delete newState[activityId];
                    return newState;
                });
                fetchReportData();
            } else {
                alert("Erro ao salvar notas.");
            }
        } catch (error) {
            console.error(error);
            alert("Erro de conexão.");
        } finally {
            setSavingGrades(false);
        }
    };

    const handleExportPDF = () => {
        if (!data) return;

        if (exportMode === "day") {
            const selectedSession = exportSessions.find(session => session.id === selectedExportSessionId);
            if (!selectedSession) {
                alert("Selecione uma aula para exportar o extrato do dia.");
                return;
            }

            const selectedDate = new Date(selectedSession.date);
            const selectedDateLabel = selectedDate.toLocaleDateString('pt-BR');
            const presentStudents = getPresentStudentsForSession(selectedSession);
            const totalPresent = getPresentCountForSession(selectedSession);
            const totalStudents = data.classOverview?.totalStudents ?? studentStats.length;
            const totalAbsent = Math.max(totalStudents - totalPresent, 0);

            const doc = new jsPDF();
            doc.setFontSize(16);
            doc.text(className.toUpperCase(), 14, 15);
            doc.setFontSize(11);
            doc.text(`Data: ${selectedDateLabel}`, 14, 23);
            doc.text(`Presentes: ${totalPresent}`, 14, 31);
            doc.text(`Ausentes: ${totalAbsent}`, 80, 31);

            let tableRows: (string | number)[][];
            let listTitle: string;
            let listTypeSuffix: string;

            if (pdfListType === "absent") {
                listTitle = "LISTA DE AUSENTES";
                listTypeSuffix = "ausentes";
                const absentStudents = getAbsentStudentsForSession(selectedSession);
                const sorted = [...absentStudents].sort((a, b) =>
                    (a.name || "").toUpperCase().localeCompare((b.name || "").toUpperCase(), 'pt-BR')
                );
                tableRows = sorted.map((student, index) => [
                    index + 1,
                    (student.name || "ALUNO").toUpperCase(),
                    student.matricula || "N/A",
                    "AUSENTE"
                ]);
                if (tableRows.length === 0) tableRows = [["-", "Nenhum aluno ausente", "-", "-"]];
            } else if (pdfListType === "complete") {
                listTitle = "LISTA COMPLETA";
                listTypeSuffix = "completa";
                const presentIds = new Set(presentStudents.map(s => s.id).filter(Boolean));
                const presentMatriculas = new Set(presentStudents.map(s => s.matricula).filter(Boolean));
                const sorted = [...studentStats].sort((a, b) =>
                    (a.name || "").toUpperCase().localeCompare((b.name || "").toUpperCase(), 'pt-BR')
                );
                tableRows = sorted.map((student, index) => {
                    const studentId = student.uid || student.matricula;
                    const isPresent = presentIds.has(studentId || "") || presentMatriculas.has(student.matricula || "");
                    return [
                        index + 1,
                        (student.name || "ALUNO").toUpperCase(),
                        student.matricula || "N/A",
                        isPresent ? "PRESENTE" : "AUSENTE"
                    ];
                });
                if (tableRows.length === 0) tableRows = [["-", "Nenhum aluno na turma", "-", "-"]];
            } else {
                listTitle = "LISTA DE PRESENTES";
                listTypeSuffix = "presentes";
                const sorted = [...presentStudents].sort((a, b) =>
                    (a.name || "").toUpperCase().localeCompare((b.name || "").toUpperCase(), 'pt-BR')
                );
                tableRows = sorted.map((student, index) => [
                    index + 1,
                    (student.name || "ALUNO").toUpperCase(),
                    student.matricula || "N/A",
                    "PRESENTE"
                ]);
                if (tableRows.length === 0) tableRows = [["-", "Nenhum aluno presente", "-", "-"]];
            }

            doc.setFontSize(12);
            doc.text(listTitle, 14, 39);

            autoTable(doc, {
                head: [["#", "Nome", "Matrícula", "Status"]],
                body: tableRows,
                startY: 45,
                styles: { fontSize: 9 },
                headStyles: { fillColor: [59, 130, 246], textColor: 255, fontStyle: "bold" },
            });

            doc.save(`lista_${listTypeSuffix}_${classId}_${selectedDateLabel.replace(/\//g, '-')}.pdf`);
            return;
        }

        // Modo Geral — com uppercase e ordenação alfabética
        const doc = new jsPDF();
        doc.text(`Relatório da Turma - ${period === 'all' ? 'Geral' : period}`, 14, 15);

        const tableColumn = ["Nome", "Matrícula", "Presenças", "Faltas", "% Freq."];
        const tableRows = [...studentStats]
            .sort((a, b) => (a.name || "").toUpperCase().localeCompare((b.name || "").toUpperCase(), 'pt-BR'))
            .map((s) => [
                (s.name || "ALUNO").toUpperCase(),
                s.matricula || "N/A",
                s.present ?? 0,
                s.absent ?? 0,
                `${s.percentage ?? 0}%`
            ]);

        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: 25,
            styles: { fontSize: 9 },
            headStyles: { fillColor: [59, 130, 246], textColor: 255, fontStyle: "bold" },
        });

        doc.save(`relatorio_turma_${classId}.pdf`);
    };

    const handleExportExcel = async () => {
        if (!data) return;

        const selectedSession = exportSessions.find(session => session.id === selectedExportSessionId);
        const sessionsForExport = exportMode === "day"
            ? (selectedSession ? [selectedSession] : [])
            : exportSessions;

        if (exportMode === "day" && sessionsForExport.length === 0) {
            alert("Selecione uma aula para exportar o extrato do dia.");
            return;
        }

        const sessionColumns = sessionsForExport.map((session, index) => ({
            header: new Date(session.date).toLocaleDateString('pt-BR'),
            key: `session_${index}`,
            width: 12,
        }));
        
        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'Prezenzaa';
        workbook.created = new Date();

        // Attendance Sheet
        const wsAttendance = workbook.addWorksheet(exportMode === "day" ? "Extrato do Dia" : "Frequência");

        if (exportMode === "day" && selectedSession) {
            const selectedDateLabel = new Date(selectedSession.date).toLocaleDateString('pt-BR');
            const presentStudents = getPresentStudentsForSession(selectedSession);
            const totalPresent = getPresentCountForSession(selectedSession);
            wsAttendance.columns = [
                { header: '#', key: 'index', width: 8 },
                { header: 'Nome', key: 'name', width: 30 },
                { header: 'Matrícula', key: 'matricula', width: 15 },
                { header: 'Status', key: 'status', width: 12 },
            ];

            wsAttendance.addRow({ index: '', name: className, matricula: '', status: '' });
            wsAttendance.addRow({ index: '', name: `Data: ${selectedDateLabel}`, matricula: '', status: '' });
            wsAttendance.addRow({ index: '', name: `Total de presentes: ${totalPresent}`, matricula: '', status: '' });
            wsAttendance.addRow({});

            presentStudents.forEach((student, index: number) => {
                wsAttendance.addRow({
                    index: index + 1,
                    name: student.name || "Aluno",
                    matricula: student.matricula || "N/A",
                    status: 'Presente'
                });
            });
        } else {
            wsAttendance.columns = [
                { header: 'Nome', key: 'name', width: 30 },
                { header: 'Matrícula', key: 'matricula', width: 15 },
                ...sessionColumns,
                { header: 'Presenças', key: 'present', width: 10 },
                { header: 'Faltas', key: 'absent', width: 10 },
            ];
            
            studentStats.forEach((s) => {
                const studentIdentifiers = getStudentIdentifiers(s);
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const row: any = {
                    name: s.name || "Aluno",
                    matricula: s.matricula || "N/A",
                    present: s.present,
                    absent: s.absent,
                };

                sessionsForExport.forEach((session, index) => {
                    const isPresent = studentIdentifiers.length > 0 &&
                        studentIdentifiers.some((identifier: string) => session.presentStudents.includes(identifier));

                    row[`session_${index}`] = isPresent ? '✅' : '❌';
                });

                wsAttendance.addRow(row);
            });
        }

        // Grades Sheet
        if (activities.length > 0) {
            const wsGrades = workbook.addWorksheet("Notas");
            
            const columns = [
                { header: 'Nome', key: 'name', width: 30 },
                { header: 'Matrícula', key: 'matricula', width: 15 },
            ];
            
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            activities.forEach((act: any) => {
                columns.push({ header: act.title, key: act.id, width: 15 });
            });
            
            wsGrades.columns = columns;

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            data.studentStats.forEach((s: any) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const row: any = { name: s.name, matricula: s.matricula };
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                activities.forEach((act: any) => {
                    row[act.id] = act.scores?.[s.uid] || act.scores?.[s.matricula] || "-";
                });
                wsGrades.addRow(row);
            });
        }

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const filename = exportMode === "day" && selectedSession
            ? `lista_presenca_${classId}_${new Date(selectedSession.date).toLocaleDateString('pt-BR').replace(/\//g, '-')}.xlsx`
            : `relatorio_turma_${classId}.xlsx`;
        saveAs(blob, filename);
    };

    if (loading && !data) return <div className="p-8 text-center">Carregando relatórios...</div>;
    
    if (!data) return (
        <div className="p-8 text-center">
            <div className="bg-red-50 border border-red-200 rounded-lg p-6 max-w-md mx-auto">
                <div className="text-red-600 mb-2">
                    <BarChart2 className="w-12 h-12 mx-auto" />
                </div>
                <h3 className="text-lg font-semibold text-red-800 mb-2">Erro ao Carregar Dados</h3>
                <p className="text-red-600 mb-4">Não foi possível carregar os dados do relatório. Tente novamente.</p>
                <Button onClick={fetchReportData} variant="outline">
                    Tentar Novamente
                </Button>
            </div>
        </div>
    );
    
    // Estado vazio - nenhuma sessão ou dados
    if (!data.studentStats || data.studentStats.length === 0) {
        return (
            <div className="p-8 text-center">
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 max-w-md mx-auto">
                    <div className="text-yellow-600 mb-2">
                        <BarChart2 className="w-12 h-12 mx-auto" />
                    </div>
                    <h3 className="text-lg font-semibold text-yellow-800 mb-2">Nenhum Dado Disponível</h3>
                    <p className="text-yellow-600 mb-4">
                        {data.warnings?.[0] || "Não há sessões ou dados de presença registrados para esta turma ainda."}
                    </p>
                    <Button onClick={fetchReportData} variant="outline">
                        Atualizar
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Toolbar */}
            <div className="flex flex-col md:flex-row justify-between gap-4 bg-white dark:bg-gray-900 p-4 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                <div className="flex gap-2">
                    <Button 
                        variant={activeSubTab === "attendance" ? "primary" : "ghost"} 
                        onClick={() => setActiveSubTab("attendance")}
                        className="text-sm"
                    >
                        <BarChart2 className="w-4 h-4 mr-2" /> Frequência
                    </Button>
                    <Button 
                        variant={activeSubTab === "grades" ? "primary" : "ghost"} 
                        onClick={() => setActiveSubTab("grades")}
                        className="text-sm"
                    >
                        <FileText className="w-4 h-4 mr-2" /> Notas
                    </Button>
                </div>

                <div className="flex gap-2 items-center">
                    <div className="flex items-center bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-1.5 border border-gray-200 dark:border-gray-700">
                        <Filter className="w-4 h-4 text-gray-500 dark:text-gray-400 mr-2" />
                        <select 
                            value={period} 
                            onChange={(e) => setPeriod(e.target.value)}
                            className="bg-transparent border-none text-sm text-gray-700 dark:text-gray-200 focus:ring-0 cursor-pointer"
                        >
                            <option value="all">Todo o Período</option>
                            <option value="month">Este Mês</option>
                            <option value="semester">Este Semestre</option>
                        </select>
                    </div>

                    <div className="flex items-center bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-1.5 border border-gray-200 dark:border-gray-700">
                        <select
                            value={exportMode}
                            onChange={(e) => setExportMode(e.target.value as "general" | "day")}
                            className="bg-transparent border-none text-sm text-gray-700 dark:text-gray-200 focus:ring-0 cursor-pointer"
                        >
                            <option value="general">Exportação Geral</option>
                            <option value="day">Exportação por Dia</option>
                        </select>
                    </div>

                    {exportMode === "day" && (
                        <>
                            <div className="flex items-center bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-1.5 border border-gray-200 dark:border-gray-700">
                                <select
                                    value={selectedExportSessionId}
                                    onChange={(e) => setSelectedExportSessionId(e.target.value)}
                                    className="bg-transparent border-none text-sm text-gray-700 dark:text-gray-200 focus:ring-0 cursor-pointer max-w-[180px]"
                                >
                                    {exportSessions.length === 0 ? (
                                        <option value="">Nenhuma aula disponível</option>
                                    ) : (
                                        exportSessions.map(session => (
                                            <option key={session.id} value={session.id}>
                                                {new Date(session.date).toLocaleDateString('pt-BR')}
                                            </option>
                                        ))
                                    )}
                                </select>
                            </div>
                            <div className="flex items-center bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-1.5 border border-gray-200 dark:border-gray-700">
                                <select
                                    value={pdfListType}
                                    onChange={(e) => setPdfListType(e.target.value as "present" | "complete" | "absent")}
                                    className="bg-transparent border-none text-sm text-gray-700 dark:text-gray-200 focus:ring-0 cursor-pointer"
                                >
                                    <option value="present">Lista de Presentes</option>
                                    <option value="complete">Lista Completa</option>
                                    <option value="absent">Lista de Ausentes</option>
                                </select>
                            </div>
                        </>
                    )}
                    
                    <div className="h-6 w-px bg-gray-300 dark:bg-gray-700 mx-1"></div>

                    <Button variant="outline" size="sm" onClick={handleExportPDF}>
                        <Download className="w-4 h-4 mr-2" /> PDF
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleExportExcel}>
                        <Download className="w-4 h-4 mr-2" /> Excel
                    </Button>
                </div>
            </div>

            {/* ATTENDANCE VIEW */}
            {activeSubTab === "attendance" && data && (
                <div className="space-y-6">
                    {/* Stats Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <Card className="p-4 border-l-4 border-l-blue-500">
                            <p className="text-sm text-gray-500 dark:text-gray-400">Média de Presença</p>
                            <p className="text-2xl font-bold">{data.classOverview?.averageAttendance ?? 0}%</p>
                        </Card>
                        <Card className="p-4 border-l-4 border-l-green-500">
                            <p className="text-sm text-gray-500 dark:text-gray-400">Total de Aulas</p>
                            <p className="text-2xl font-bold">{data.classOverview?.totalSessionsOccurred ?? 0}</p>
                        </Card>
                        <Card className="p-4 border-l-4 border-l-purple-500">
                            <p className="text-sm text-gray-500 dark:text-gray-400">Total de Alunos</p>
                            <p className="text-2xl font-bold">{data.classOverview?.totalStudents ?? 0}</p>
                        </Card>
                    </div>

                    {/* Chart */}
                    <Card className="p-6">
                        <h3 className="text-lg font-bold mb-4 text-gray-900 dark:text-gray-100">Desempenho da Turma</h3>
                        {(() => {
                            const chartData = [...(data.studentStats || [])].sort((a, b) =>
                                (a.name || "").localeCompare((b.name || ""), 'pt-BR')
                            );
                            const ROW_HEIGHT = 36;
                            const MIN_HEIGHT = 300;
                            const MAX_VISIBLE_HEIGHT = 480;
                            const chartHeight = Math.max(chartData.length * ROW_HEIGHT, MIN_HEIGHT);
                            const containerHeight = Math.min(chartHeight, MAX_VISIBLE_HEIGHT);
                            const needsScroll = chartHeight > MAX_VISIBLE_HEIGHT;
                            return (
                                <div
                                    className={needsScroll ? "overflow-y-auto" : ""}
                                    style={{ height: `${containerHeight}px` }}
                                >
                                    <div style={{ height: `${chartHeight}px`, width: "100%" }}>
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart
                                                data={chartData}
                                                layout="vertical"
                                                margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
                                            >
                                                <CartesianGrid stroke="rgba(107,114,128,0.25)" strokeDasharray="3 3" horizontal={false} />
                                                <XAxis
                                                    type="number"
                                                    domain={[0, 100]}
                                                    tick={{ fill: "#9ca3af", fontSize: 11 }}
                                                    tickFormatter={(v) => `${v}%`}
                                                />
                                                <YAxis
                                                    type="category"
                                                    dataKey="name"
                                                    width={160}
                                                    tick={{ fontSize: 11, fill: "#9ca3af" }}
                                                    tickFormatter={(name: string) =>
                                                        name && name.length > 22 ? name.slice(0, 20) + "…" : name
                                                    }
                                                />
                                                <Tooltip
                                                    contentStyle={{ backgroundColor: "var(--background)", borderColor: "#374151", borderRadius: "0.75rem", color: "var(--foreground)" }}
                                                    formatter={(v) => [`${v}%`, "% Presença"]}
                                                />
                                                <Bar dataKey="percentage" fill="#3b82f6" name="% Presença" radius={[0, 4, 4, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>
                            );
                        })()}
                    </Card>

                    {/* Table */}
                    <Card className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                                    <tr>
                                        <th className="px-6 py-3 font-semibold text-gray-700 dark:text-gray-200">Aluno</th>
                                        <th className="px-6 py-3 font-semibold text-gray-700 dark:text-gray-200 text-center">Presenças</th>
                                        <th className="px-6 py-3 font-semibold text-gray-700 dark:text-gray-200 text-center">Faltas</th>
                                        <th className="px-6 py-3 font-semibold text-gray-700 dark:text-gray-200 text-center">% Freq.</th>
                                        <th className="px-6 py-3 font-semibold text-gray-700 dark:text-gray-200 text-center">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                                    {(data.studentStats || []).map((s: any, i: number) => (
                                        <tr key={i} className={`hover:bg-gray-50 dark:hover:bg-gray-800/70 ${s.isActive === false ? 'bg-gray-50 dark:bg-gray-800/60 opacity-60' : ''}`}>
                                            <td className="px-6 py-3 font-medium">
                                                <div className="flex items-center gap-2">
                                                    {s.name}
                                                    {s.isActive === false && (
                                                        <span className="text-[10px] uppercase font-bold bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-300 px-2 py-0.5 rounded-full">
                                                            Inativo
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="block text-xs text-gray-400 dark:text-gray-500 font-normal">{s.matricula}</span>
                                            </td>
                                            <td className="px-6 py-3 text-center">{s.present}</td>
                                            <td className="px-6 py-3 text-center text-red-500">{s.absent}</td>
                                            <td className="px-6 py-3 text-center font-bold">
                                                <div className="flex items-center justify-center gap-2">
                                                    <div className="w-16 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                                        <div 
                                                            className={`h-full rounded-full ${s.percentage >= 75 ? 'bg-green-500' : s.percentage >= 70 ? 'bg-yellow-500' : 'bg-red-500'}`}
                                                            style={{ width: `${s.percentage}%` }}
                                                        />
                                                    </div>
                                                    {s.percentage}%
                                                </div>
                                            </td>
                                            <td className="px-6 py-3 text-center">
                                                <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                                                    s.status === 'ok' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' :
                                                    s.status === 'warning' ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300' :
                                                    'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                                                }`}>
                                                    {s.status === 'ok' ? 'Regular' : s.status === 'warning' ? 'Atenção' : 'Crítico'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                </div>
            )}

            {/* GRADES VIEW */}
            {activeSubTab === "grades" && (
                <div className="space-y-6">
                    <div className="flex justify-end">
                        <Button onClick={() => setIsNewActivityModalOpen(true)}>
                            <Plus className="w-4 h-4 mr-2" /> Nova Atividade
                        </Button>
                    </div>

                    <div className="space-y-4">
                        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                        {activities.map((activity: any) => (
                            <Card key={activity.id} className="overflow-hidden">
                                <div 
                                    className="p-4 bg-gray-50 dark:bg-gray-800/70 flex justify-between items-center cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                                    onClick={() => setExpandedActivity(expandedActivity === activity.id ? null : activity.id)}
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="bg-white dark:bg-gray-900 p-2 rounded border border-gray-200 dark:border-gray-700">
                                            {expandedActivity === activity.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-gray-900 dark:text-gray-100">{activity.title}</h3>
                                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                                Peso: {activity.weight} | Data: {new Date(activity.date).toLocaleDateString('pt-BR')}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <span className="text-sm text-gray-600 dark:text-gray-300">
                                            {Object.keys(activity.scores || {}).length}/{(data.studentStats || []).length} Notas
                                        </span>
                                    </div>
                                </div>

                                {expandedActivity === activity.id && (
                                    <div className="p-4 border-t border-gray-200 dark:border-gray-800">
                                        <div className="overflow-x-auto max-h-[400px]">
                                            <table className="w-full text-left text-sm">
                                                <thead className="bg-gray-50 dark:bg-gray-800 sticky top-0">
                                                    <tr>
                                                        <th className="px-4 py-2 text-gray-700 dark:text-gray-200">Estudante</th>
                                                        <th className="px-4 py-2 w-32 text-gray-700 dark:text-gray-200">Nota (0-10)</th>
                                                        <th className="px-4 py-2 text-gray-700 dark:text-gray-200">Observação</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                                                    {(data.studentStats || []).map((s: any) => {
                                                        const currentScore = gradesBuffer[activity.id]?.[s.uid] ?? gradesBuffer[activity.id]?.[s.matricula] ?? activity.scores?.[s.uid] ?? activity.scores?.[s.matricula] ?? "";
                                                        const isModified = gradesBuffer[activity.id]?.[s.uid] !== undefined || gradesBuffer[activity.id]?.[s.matricula] !== undefined;
                                                        
                                                        return (
                                                            <tr key={s.matricula}>
                                                                <td className="px-4 py-2 font-medium">{s.name}</td>
                                                                <td className="px-4 py-2">
                                                                    <Input 
                                                                        type="number" 
                                                                        min={0} 
                                                                        max={10} 
                                                                        step={0.1}
                                                                        value={currentScore}
                                                                        onChange={(e) => handleGradeChange(activity.id, s.uid || s.matricula, e.target.value)}
                                                                        className={`h-8 ${isModified ? "border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/30" : ""}`}
                                                                    />
                                                                </td>
                                                                <td className="px-4 py-2 text-gray-500 dark:text-gray-400 italic text-xs">
                                                                    {activity.observations?.[s.uid] || activity.observations?.[s.matricula] || "-"}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                        
                                        <div className="mt-4 flex justify-end">
                                            {gradesBuffer[activity.id] && Object.keys(gradesBuffer[activity.id]).length > 0 && (
                                                <Button 
                                                    onClick={() => handleSaveBatchGrades(activity.id)} 
                                                    isLoading={savingGrades}
                                                    className="bg-green-600 hover:bg-green-700"
                                                >
                                                    <Save className="w-4 h-4 mr-2" />
                                                    Salvar Alterações ({Object.keys(gradesBuffer[activity.id]).length})
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </Card>
                        ))}
                        {activities.length === 0 && (
                            <div className="text-center py-12 text-gray-400 dark:text-gray-500 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl">
                                Nenhuma atividade cadastrada.
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* NEW ACTIVITY MODAL */}
            {isNewActivityModalOpen && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-gray-900 rounded-xl shadow-xl w-full max-w-md p-6 border border-gray-200 dark:border-gray-800">
                        <h3 className="text-lg font-bold mb-4 text-gray-900 dark:text-gray-100">Nova Atividade Avaliativa</h3>
                        <form onSubmit={handleCreateActivity} className="space-y-4">
                            <Input 
                                label="Título" 
                                required 
                                placeholder="Ex: Prova Bimestral"
                                value={newActivity.title}
                                onChange={e => setNewActivity({...newActivity, title: e.target.value})}
                            />
                            <div className="grid grid-cols-2 gap-4">
                                <Input 
                                    label="Peso" 
                                    type="number" 
                                    min={0.1} 
                                    step={0.1}
                                    required 
                                    value={newActivity.weight}
                                    onChange={e => setNewActivity({...newActivity, weight: Number(e.target.value)})}
                                />
                                <Input 
                                    label="Data" 
                                    type="date" 
                                    required 
                                    value={newActivity.date}
                                    onChange={e => setNewActivity({...newActivity, date: e.target.value})}
                                />
                            </div>
                            
                            <div className="flex justify-end gap-2 pt-4">
                                <Button type="button" variant="ghost" onClick={() => setIsNewActivityModalOpen(false)}>Cancelar</Button>
                                <Button type="submit">Criar Atividade</Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
