"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { 
  ArrowLeft, Users, FileText, BarChart2, Plus, Upload, 
  Trash2, File, Image as ImageIcon, Video, Link as LinkIcon, Settings, Eye, EyeOff, X, RefreshCcw, Pencil
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import ClassReports from "@/components/teacher/ClassReports";
import { 
  getClassDetails, 
  addStudentToClass, 
  importStudentsFromCSV, 
  getClassAnalytics, 
  getMaterials, 
  addMaterial, 
  deleteMaterial, 
  updateClassSettings,
  deleteClass,
  removeStudentFromClass,
  toggleMaterialVisibility,
  updateMaterial,
  recalculateSession,
  recalculateClassAttendance,
  getAllTeacherStudents,
  restoreClassFiles,
  Material 
} from "@/actions/teacher";
import { repairClassStudentUIDs } from "@/actions/repair";
import { getSession } from "@/actions/auth";
import Papa from "papaparse";
import { useToast } from "@/contexts/ToastContext";
import { resolveStudentDisplayName } from "@/lib/student-name";

interface Student {
    name: string;
    matricula: string;
    email: string;
    uid?: string;
}

interface SyllabusContent {
    content: string;
    objectives: string;
    bibliographyBasic: string;
    bibliographyComplementary: string;
}

interface ClassDetailsData {
    id: string;
    className: string;
    students?: Student[];
    description?: string;
    schedule?: string;
    room?: string;
    teacherName?: string;
    syllabus?: SyllabusContent;
    totalClasses?: string | number;
    syllabusUrl?: string;
}

interface TeacherStudentProfile {
    matricula: string;
    name: string;
    email?: string | null;
    uid?: string | null;
}

function normalizeClassStudent(student: Student): Student {
    return {
        ...student,
        name: resolveStudentDisplayName({
            candidates: [student.name],
            matricula: student.matricula
        })
    };
}

type MaterialFormState = Pick<Material, "title" | "type" | "url" | "targetMatricula" | "classDate" | "isVisible">;

interface Analytics {
    attendanceRate: number;
    totalSessions: number;
    averageAttendance: number;
    history: { id: string; date: string; status: string; present: number; absent: number }[];
    distribution: { name: string; value: number }[];
}

export default function ClassDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const classId = params.id as string;
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState<"students" | "analytics" | "materials" | "settings">("students");
  const [classData, setClassData] = useState<ClassDetailsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [recalculating, setRecalculating] = useState<string | null>(null);
  const [recalculatingClass, setRecalculatingClass] = useState(false);
  const [repairingUIDs, setRepairingUIDs] = useState(false);

  useEffect(() => {
      getSession().then(session => {
          if (session && (session.role === 'teacher' || session.role === 'TEACHER')) {
              setTeacherId(session.uid);
          }
      });
  }, []);

  // Students State
  const [students, setStudents] = useState<Student[]>([]);
  const [isAddStudentOpen, setIsAddStudentOpen] = useState(false);
  const [newStudent, setNewStudent] = useState({ name: "", matricula: "", email: "" });
  const [importing, setImporting] = useState(false);

  // Analytics State
  const [analytics, setAnalytics] = useState<Analytics | null>(null);

  // Materials State
  const [materials, setMaterials] = useState<Material[]>([]);
  const [isAddMaterialOpen, setIsAddMaterialOpen] = useState(false);
  const [newMaterial, setNewMaterial] = useState<MaterialFormState>({ title: "", type: "pdf", url: "", targetMatricula: "", classDate: new Date().toISOString().split('T')[0], isVisible: true });
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  
  // Edit Material State
  const [isEditMaterialOpen, setIsEditMaterialOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);
  const [editMaterialForm, setEditMaterialForm] = useState<MaterialFormState>({ title: "", type: "pdf", url: "", targetMatricula: "", classDate: "", isVisible: true });
  const [savingMaterial, setSavingMaterial] = useState(false);

  const handleOpenEditMaterial = (material: Material) => {
      setEditingMaterial(material);
      setEditMaterialForm({
          title: material.title,
          type: material.type,
          url: material.url,
          targetMatricula: material.targetMatricula || "",
          classDate: material.classDate || new Date().toISOString().split('T')[0],
          isVisible: material.isVisible !== false
      });
      setIsEditMaterialOpen(true);
  };

  const handleUpdateMaterial = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!editingMaterial) return;
      
      setSavingMaterial(true);
      const res = await updateMaterial(classId, editingMaterial.id, editMaterialForm);
      
      if (res.success) {
          setMaterials(prev => prev.map(m => m.id === editingMaterial.id ? { ...m, ...editMaterialForm } : m));
          setIsEditMaterialOpen(false);
          setEditingMaterial(null);
          addToast("Material atualizado com sucesso!", "success");
      } else {
          addToast("Erro ao atualizar material.", "error");
      }
      setSavingMaterial(false);
  };


  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > 50 * 1024 * 1024) {
          addToast("O arquivo excede o limite de 50MB.", "error");
          return;
      }

      setUploading(true);
      setUploadProgress(0);

      const formData = new FormData();
      formData.append("file", file);
      formData.append("classId", classId);

      try {
          const res = await fetch("/api/v1/upload", {
              method: "POST",
              body: formData
          });

          if (!res.ok) {
              const err = await res.json();
              throw new Error(err.message || "Erro no upload");
          }

          const data = await res.json();
          setNewMaterial(prev => ({
              ...prev,
              url: data.url,
              title: prev.title || file.name, // Auto-fill title if empty
              type: file.name.endsWith('.pdf') ? 'pdf' : 'link' // Default fallback
          }));
          setUploadProgress(100);
          addToast("Upload concluído com sucesso!", "success");
      } catch (error) {
          console.error(error);
          addToast("Erro ao fazer upload do arquivo.", "error");
      } finally {
          setUploading(false);
      }
  };

  // Settings State
  const [settings, setSettings] = useState({ 
      description: "", 
      schedule: "", 
      room: "", 
      teacherName: "",
      syllabus: {
          content: "",
          objectives: "",
          bibliographyBasic: "",
          bibliographyComplementary: ""
      },
      totalClasses: "",
      syllabusUrl: "" // Added syllabusUrl
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Grades State
  const [isGradeModalOpen, setIsGradeModalOpen] = useState(false);
  const [selectedStudentForGrade, setSelectedStudentForGrade] = useState<Student | null>(null);
  const [gradeForm, setGradeForm] = useState({ title: "Atividade", score: "", observation: "", term: "1º Bimestre" });
  const [savingGrade, setSavingGrade] = useState(false);

  const handleOpenGradeModal = (student: Student) => {
      setSelectedStudentForGrade(student);
      setGradeForm({ title: "Atividade", score: "", observation: "", term: "1º Bimestre" });
      setIsGradeModalOpen(true);
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedStudentForGrade) return;

      setSavingGrade(true);
      try {
          const res = await fetch(`/api/v1/classes/${classId}/grades`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                  studentId: selectedStudentForGrade.uid || selectedStudentForGrade.matricula, // Prefer UID if available
                  studentName: selectedStudentForGrade.name,
                  ...gradeForm
              })
          });

          if (res.ok) {
              addToast("Nota lançada com sucesso!", "success");
              setIsGradeModalOpen(false);
              setGradeForm({ title: "Atividade", score: "", observation: "", term: "1º Bimestre" });
          } else {
              const err = await res.json();
              console.error("Grade Error:", err);
              
              if (err.errors) {
                  // Zod errors
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const messages = err.errors.map((e: any) => `${e.path.join('.')}: ${e.message}`).join('\n');
                  addToast(`Erro de validação:\n${messages}`, "error");
              } else {
                  addToast(err.message || err.detail || "Erro ao lançar nota.", "error");
              }
          }
      } catch (error) {
          console.error(error);
          addToast("Erro de conexão.", "error");
      } finally {
          setSavingGrade(false);
      }
  };

  const handleRecalculate = async (sessionId: string) => {
      if (!confirm("Deseja recalcular as presenças desta aula baseando-se nos registros brutos? Use isso apenas se houver inconsistências.")) return;
      
      setRecalculating(sessionId);
      const res = await recalculateSession(sessionId);
      if (res.success) {
          addToast(res.message, "success");
          loadData(); // Refresh
      } else {
          addToast(res.message, "error");
      }
      setRecalculating(null);
  };

  const handleRecalculateClass = async () => {
      if (!confirm("Isso irá verificar e recalcular as presenças de TODAS as sessões desta turma. Pode levar alguns segundos. Deseja continuar?")) return;
      
      setRecalculatingClass(true);
      try {
          const res = await recalculateClassAttendance(classId);
          if (res.success) {
              addToast(res.message, "success");
              loadData(); // Refresh analytics and history
          } else {
              addToast(res.message, "error");
          }
      } catch (error) {
          console.error(error);
          addToast("Erro ao processar.", "error");
      } finally {
          setRecalculatingClass(false);
      }
  };

  const handleRepairUIDs = async () => {
      if (!confirm("Isso será corrigir os UIDs dos alunos para corresponder aos dados corretos no sistema. Isso é necessário se os alunos não estão sendo contabilizados corretamente nas presenças. Deseja continuar?")) return;
      
      setRepairingUIDs(true);
      try {
          const res = await repairClassStudentUIDs(classId);
          if (res.success) {
              addToast(`✅ ${res.message}`, "success");
              loadData(); // Refresh students and analytics
          } else {
              addToast(res.message || "Erro ao reparar UIDs.", "error");
          }
      } catch (error) {
          console.error(error);
          addToast("Erro ao processar reparo.", "error");
      } finally {
          setRepairingUIDs(false);
      }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
        const data = await getClassDetails(classId);
        if (data) {
            const classData = data as ClassDetailsData;
            setClassData(classData);
            setStudents((classData.students || []).map(normalizeClassStudent));
            setSettings({
                description: classData.description || "",
                schedule: classData.schedule || "",
                room: classData.room || "",
                teacherName: classData.teacherName || "",
                syllabus: classData.syllabus || { content: "", objectives: "", bibliographyBasic: "", bibliographyComplementary: "" },
                totalClasses: classData.totalClasses || "",
                syllabusUrl: classData.syllabusUrl || ""
            });

            // Refresh students list with latest profile data
            if (teacherId) {
                // Ensure classData.students is not null/undefined before accessing
                const currentStudents = classData.students || [];
                
                if (currentStudents.length > 0) {
                    const allTeacherStudents = await getAllTeacherStudents(teacherId) as TeacherStudentProfile[];
                    
                    // Filter those who are in this class
                    const hydratedStudents = allTeacherStudents.filter((s) => 
                        currentStudents.some((staticS) => staticS.matricula === s.matricula)
                    );
                    
                    // Map back to Student interface
                    const mergedStudents = currentStudents.map((staticS) => {
                        const fresh = hydratedStudents.find((s) => s.matricula === staticS.matricula);
                        return normalizeClassStudent({
                            ...staticS,
                            name: resolveStudentDisplayName({
                                candidates: [fresh?.name, staticS.name],
                                matricula: staticS.matricula
                            }),
                            email: fresh?.email ?? staticS.email,
                            uid: fresh?.uid ?? staticS.uid,
                        });
                    });
                    
                    setStudents(mergedStudents);
                }
            }
        }
        
        // Load other data in parallel
        const stats = await getClassAnalytics(classId);
        setAnalytics(stats);

        const mats = await getMaterials(classId);
        setMaterials(mats);
    } catch (error) {
        console.error("Error loading class data:", error);
    } finally {
        setLoading(false);
    }
  }, [classId, teacherId]); // Added teacherId dependency

  useEffect(() => {
    loadData();
  }, [loadData]);

  // --- Student Handlers ---
  const handleAddStudent = async (e: React.FormEvent) => {
      e.preventDefault();
      const res = await addStudentToClass(classId, newStudent);
      if (res.success) {
          addToast("Estudante adicionado com sucesso!", "success");
          setStudents(prev => [...prev, { ...newStudent, uid: "temp-" + Date.now() }]); // Optimistic update
          setIsAddStudentOpen(false);
          setNewStudent({ name: "", matricula: "", email: "" });
          loadData(); // Refresh to be sure
      } else {
          addToast("Erro ao adicionar estudante.", "error");
      }
  };

  const handleCSVImport = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      
      setImporting(true);
      Papa.parse(file, {
          header: true,
          complete: async (results) => {
              const parsedStudents = results.data.map((row) => {
                  const sourceRow = typeof row === "object" && row !== null
                    ? (row as Record<string, unknown>)
                    : {};

                  // Normalize keys to lowercase for flexible matching
                  const normalizedRow = Object.keys(sourceRow).reduce<Record<string, string>>((acc, key) => {
                      const value = sourceRow[key];
                      acc[key.toLowerCase()] = typeof value === "string" ? value : String(value ?? "");
                      return acc;
                  }, {});

                  return {
                      matricula: normalizedRow.matricula || normalizedRow.id || "",
                      name: normalizedRow.name || normalizedRow.nome || "",
                      email: normalizedRow.email || ""
                  };
              }).filter((s: Student) => s.matricula && s.name); // Email is optional in backend logic now

              if (parsedStudents.length > 0) {
                  const res = await importStudentsFromCSV(classId, parsedStudents);
                  if (res.success) {
                      addToast(`Importação concluída: ${res.results.length} processados.`, "success");
                      loadData();
                  } else {
                      addToast("Erro ao processar importação.", "error");
                  }
              } else {
                  addToast("Nenhum estudante válido encontrado no CSV. Verifique as colunas (matricula, name/nome).", "warning");
              }
              setImporting(false);
          },
          error: (error) => {
              console.error("CSV Parse Error:", error);
              addToast("Erro ao ler o arquivo CSV.", "error");
              setImporting(false);
          }
      });
      e.target.value = "";
  };

  const handleDeleteStudent = async (matricula: string) => {
      if (confirm("Tem certeza que deseja remover este estudante da turma?")) {
          const res = await removeStudentFromClass(classId, matricula);
          if (res.success) {
              setStudents(prev => prev.filter(s => s.matricula !== matricula));
              addToast("Estudante removido com sucesso.", "success");
          } else {
              addToast(res.message || "Erro ao remover estudante.", "error");
          }
      }
  };

  // --- Material Handlers ---
  const handleAddMaterial = async (e: React.FormEvent) => {
      e.preventDefault();
      const res = await addMaterial(classId, newMaterial);
      if (res.success && res.material) {
          setMaterials(prev => [res.material!, ...prev]);
          setIsAddMaterialOpen(false);
          setNewMaterial({ title: "", type: "pdf", url: "", targetMatricula: "", classDate: new Date().toISOString().split('T')[0], isVisible: true });
      }
  };

  const handleDeleteMaterial = async (id: string) => {
      if (confirm("Tem certeza que deseja excluir este material?")) {
          await deleteMaterial(classId, id);
          setMaterials(prev => prev.filter(m => m.id !== id));
      }
  };

  const handleToggleVisibility = async (materialId: string, currentStatus: boolean) => {
      if (!teacherId) return;
      // Optimistic update
      setMaterials(prev => prev.map(m => m.id === materialId ? { ...m, isVisible: !currentStatus } : m));
      
      const res = await toggleMaterialVisibility(classId, materialId, !currentStatus, teacherId);
      if (!res.success) {
          // Revert if failed
          setMaterials(prev => prev.map(m => m.id === materialId ? { ...m, isVisible: currentStatus } : m));
          addToast("Erro ao alterar visibilidade.", "error");
      }
  };

  const [uploadingSyllabus, setUploadingSyllabus] = useState(false);

  const handleSyllabusUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > 50 * 1024 * 1024) {
          addToast("O arquivo excede o limite de 50MB.", "error");
          return;
      }

      setUploadingSyllabus(true);
      const formData = new FormData();
      formData.append("file", file);
      formData.append("classId", classId);

      try {
          const res = await fetch("/api/v1/upload", {
              method: "POST",
              body: formData
          });

          if (!res.ok) {
              const err = await res.json();
              throw new Error(err.message || "Erro no upload");
          }

          const data = await res.json();
          setSettings(prev => ({ ...prev, syllabusUrl: data.url }));
          addToast("Plano de Ensino enviado com sucesso!", "success");
      } catch (error) {
          console.error(error);
          addToast("Erro ao fazer upload do Plano de Ensino.", "error");
      } finally {
          setUploadingSyllabus(false);
      }
  };

  // --- Settings Handler ---
  const handleSaveSettings = async (e: React.FormEvent) => {
      e.preventDefault();
      
      const total = Number(settings.totalClasses);
      if (!total || total < 1 || total > 365) {
          addToast("O número total de aulas deve ser entre 1 e 365.", "warning");
          return;
      }

      setSavingSettings(true);
      const res = await updateClassSettings(classId, {
          ...settings,
          totalClasses: total // Ensure it's number
      });
      if (res.success) {
          addToast("Configurações salvas com sucesso!", "success");
      } else {
          addToast("Erro ao salvar configurações.", "error");
      }
      setSavingSettings(false);
  };

  const [restoringFiles, setRestoringFiles] = useState(false);

  const handleRestoreFiles = async () => {
      setRestoringFiles(true);
      const res = await restoreClassFiles(classId);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = res as any; // Quick fix for type inference if needed

      if (data.success) {
          if (data.restored > 0) {
              addToast(`Sucesso! ${data.restored} arquivos órfãos foram restaurados e adicionados como rascunho.`, "success");
              loadData(); // Refresh materials list
          } else {
              addToast("Nenhum arquivo perdido encontrado. Tudo certo!", "success");
          }
      } else {
          addToast("Erro ao verificar arquivos.", "error");
      }
      setRestoringFiles(false);
  };

  const handleDeleteClass = async () => {
      setDeleting(true);
      const res = await deleteClass(classId);
      if (res.success) {
          router.push("/teacher");
          addToast("Turma excluída com sucesso.", "success");
      } else {
          addToast(res.message || "Erro ao excluir turma.", "error");
      }
      setDeleting(false);
  };

  if (loading) return <div className="p-8 text-center text-gray-600 dark:text-gray-300">Carregando dados da turma...</div>;
  if (!classData) return <div className="p-8 text-center text-red-500">Turma não encontrada ou erro ao carregar.</div>;

  return (
    <div className="p-8 max-w-7xl mx-auto min-h-screen bg-gray-50 dark:bg-gray-950">
      {/* Header */}
      <header className="mb-8">
        <button onClick={() => router.back()} className="flex items-center text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 mb-4 transition-colors">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar para Dashboard
        </button>
        <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-4">
            <div>
                <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">{classData.className}</h1>
                <p className="text-gray-500 dark:text-gray-400">{students.length} Estudantes Matriculados</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <ThemeToggle />
                <Button variant={activeTab === "students" ? "primary" : "ghost"} onClick={() => setActiveTab("students")}>
                    <Users className="w-4 h-4 mr-2" /> Estudantes
                </Button>
                <button
                    onClick={() => loadData()}
                    className="p-2 text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                    title="Sincronizar Lista"
                >
                    <RefreshCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                    onClick={handleRecalculateClass}
                    disabled={recalculatingClass}
                    className={`p-2 rounded-lg transition-colors ${recalculatingClass ? 'text-blue-400 bg-blue-50 dark:bg-blue-950/30' : 'text-gray-500 dark:text-gray-400 hover:text-green-600 dark:hover:text-green-300 hover:bg-green-50 dark:hover:bg-green-950/30'}`}
                    title="Processar e Recalcular Presenças da Turma"
                >
                    <BarChart2 className={`w-4 h-4 ${recalculatingClass ? 'animate-pulse' : ''}`} />
                </button>
                <Button variant={activeTab === "analytics" ? "primary" : "ghost"} onClick={() => setActiveTab("analytics")}>
                    <BarChart2 className="w-4 h-4 mr-2" /> Relatórios
                </Button>
                <Button variant={activeTab === "materials" ? "primary" : "ghost"} onClick={() => setActiveTab("materials")}>
                    <FileText className="w-4 h-4 mr-2" /> Conteúdo
                </Button>
                <Button variant={activeTab === "settings" ? "primary" : "ghost"} onClick={() => setActiveTab("settings")}>
                    <Settings className="w-4 h-4 mr-2" /> Configurações
                </Button>
            </div>
        </div>
      </header>

      {/* Content */}
      <div className="space-y-6">
        
        {/* STUDENTS TAB */}
        {activeTab === "students" && (
            <Card className="p-6">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-bold">Lista de Estudantes</h2>
                    <div className="flex gap-2">
                        <div className="relative">
                            <input 
                                type="file" 
                                accept=".csv"
                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                onChange={handleCSVImport}
                                disabled={importing}
                            />
                            <Button variant="outline" isLoading={importing}>
                                <Upload className="w-4 h-4 mr-2" />
                                Importar CSV
                            </Button>
                        </div>
                        <Button onClick={() => setIsAddStudentOpen(true)}>
                            <Plus className="w-4 h-4 mr-2" />
                            Adicionar Estudante
                        </Button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="border-b border-gray-200 dark:border-gray-800 text-gray-500 dark:text-gray-400 text-sm">
                                <th className="pb-3 pl-2">Nome</th>
                                <th className="pb-3">Matrícula</th>
                                <th className="pb-3">Email</th>
                                <th className="pb-3 text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                            {students.map((student, i) => (
                                <tr key={i} className="group hover:bg-gray-50 dark:hover:bg-gray-800/70">
                                    <td className="py-3 pl-2 font-medium">
                                        <div className="flex items-center gap-3">
                                            {/* Avatar (if available, we need to add avatar to Student interface first, but let's use a placeholder or initials for now) */}
                                            <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-300 font-bold text-xs">
                                                {student.name.substring(0, 2).toUpperCase()}
                                            </div>
                                            <div>
                                                {student.name}
                                                {/* Optional: Add indicator if synced */}
                                            </div>
                                        </div>
                                    </td>
                                    <td className="py-3 text-gray-500 dark:text-gray-400 font-mono text-sm">{student.matricula}</td>
                                    <td className="py-3 text-gray-500 dark:text-gray-400">{student.email}</td>
                                    <td className="py-3 text-right">
                                        <button 
                                            onClick={() => handleOpenGradeModal(student)}
                                            className="text-gray-400 dark:text-gray-500 hover:text-blue-500 dark:hover:text-blue-300 p-1 mr-2"
                                            title="Lançar Nota"
                                        >
                                            <FileText className="w-4 h-4" />
                                        </button>
                                        <button 
                                            onClick={() => handleDeleteStudent(student.matricula)}
                                            className="text-gray-400 dark:text-gray-500 hover:text-red-500 dark:hover:text-red-300 p-1"
                                            title="Remover Estudante"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {students.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="py-8 text-center text-gray-400 dark:text-gray-500">
                                        Nenhum estudante cadastrado.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>
        )}

        {/* ANALYTICS TAB */}
        {activeTab === "analytics" && (
            <div className="space-y-8">
                <ClassReports classId={classId} />
                
                {analytics && analytics.history && analytics.history.length > 0 && (
                    <Card className="p-6">
                        <h3 className="text-lg font-bold mb-4">Histórico de Aulas</h3>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-gray-800">
                                    <tr>
                                        <th className="px-4 py-2">Data</th>
                                        <th className="px-4 py-2">Status</th>
                                        <th className="px-4 py-2 text-center">Presenças</th>
                                        <th className="px-4 py-2 text-center">Ausências</th>
                                        <th className="px-4 py-2 text-right">Ações</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                    {analytics.history.map((session) => (
                                        <tr key={session.id}>
                                            <td className="px-4 py-2">{session.date}</td>
                                            <td className="px-4 py-2">
                                                <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                                                    session.status === 'OPEN' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' :
                                                    session.status === 'CANCELLED' ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300' :
                                                    'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
                                                }`}>
                                                    {session.status === 'OPEN' ? 'Aberta' : 
                                                     session.status === 'CANCELLED' ? 'Cancelada' : 'Finalizada'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2 text-center">{session.present}</td>
                                            <td className="px-4 py-2 text-center text-gray-500 dark:text-gray-400">{session.absent}</td>
                                            <td className="px-4 py-2 text-right">
                                                <button 
                                                    onClick={() => handleRecalculate(session.id)}
                                                    className="text-blue-600 dark:text-blue-300 hover:text-blue-800 dark:hover:text-blue-200 p-1 flex items-center justify-end gap-1 ml-auto"
                                                    title="Recalcular Presenças"
                                                    disabled={recalculating === session.id}
                                                >
                                                    <RefreshCcw className={`w-4 h-4 ${recalculating === session.id ? 'animate-spin' : ''}`} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                )}
            </div>
        )}

        {/* MATERIALS TAB */}
        {activeTab === "materials" && (
            <Card className="p-6">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-bold">Material Didático</h2>
                    <Button onClick={() => setIsAddMaterialOpen(true)}>
                        <Plus className="w-4 h-4 mr-2" />
                        Adicionar Material
                    </Button>
                </div>

                <div className="flex flex-col gap-6">
                    {/* Group by Date */}
                    {Object.entries(materials.reduce((acc, material) => {
                        const date = material.classDate || "Sem data";
                        if (!acc[date]) acc[date] = [];
                        acc[date].push(material);
                        return acc;
                    }, {} as Record<string, Material[]>)).sort((a, b) => b[0].localeCompare(a[0])).map(([date, mats]) => (
                        <div key={date}>
                            <h3 className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3 pl-1 flex items-center">
                                <span className="w-2 h-2 rounded-full bg-blue-400 mr-2"></span>
                                {date === "Sem data" ? "Materiais Gerais" : new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {mats.map((material) => (
                                    <div key={material.id} className={`border rounded-xl p-4 hover:shadow-md transition-shadow bg-white dark:bg-gray-900 dark:border-gray-800 flex flex-col justify-between group ${material.isVisible === false ? 'border-dashed border-gray-300 dark:border-gray-700' : ''}`}>
                                        <div className="flex items-start">
                                            <div className={`p-2 rounded-lg mr-3 ${material.isVisible !== false ? "bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300" : "bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500"}`}>
                                                {material.type === 'pdf' && <File className="w-6 h-6" />}
                                                {material.type === 'image' && <ImageIcon className="w-6 h-6" />}
                                                {material.type === 'video' && <Video className="w-6 h-6" />}
                                                {material.type === 'link' && <LinkIcon className="w-6 h-6" />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-1">
                                                    {material.isVisible === false ? (
                                                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full">Rascunho</span>
                                                    ) : (
                                                        <span className="text-[10px] font-bold uppercase tracking-wider text-green-600 dark:text-green-300 bg-green-50 dark:bg-green-900/30 px-2 py-0.5 rounded-full">Publicado</span>
                                                    )}
                                                </div>
                                                <h4 className={`font-semibold line-clamp-1 ${material.isVisible !== false ? "text-gray-900 dark:text-gray-100" : "text-gray-500 dark:text-gray-400"}`} title={material.title}>
                                                    {material.title}
                                                </h4>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                                    Adicionado em {new Date(material.createdAt).toLocaleDateString('pt-BR')}
                                                </p>
                                                {material.targetMatricula && (
                                                    <span className="mt-2 inline-block text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 px-2 py-1 rounded">
                                                        Apenas para: {material.targetMatricula}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex justify-end gap-2 mt-4 pt-2 border-t border-gray-100 dark:border-gray-800 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button 
                                                onClick={() => handleToggleVisibility(material.id, material.isVisible !== false)}
                                                className={`p-2 rounded-lg transition-colors ${material.isVisible !== false ? 'text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/30' : 'text-blue-600 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/40'}`}
                                                title={material.isVisible !== false ? "Ocultar para alunos" : "Mostrar para alunos"}
                                            >
                                                {material.isVisible !== false ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                            </button>
                                            <button 
                                                onClick={() => handleOpenEditMaterial(material)}
                                                className="p-2 text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                                                title="Editar Material"
                                            >
                                                <Pencil className="w-4 h-4" />
                                            </button>
                                            <button 
                                                onClick={() => handleDeleteMaterial(material.id)}
                                                className="p-2 text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                                                title="Excluir Material"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>

                                ))}
                            </div>
                        </div>
                    ))}
                    
                    {materials.length === 0 && (
                        <div className="col-span-full py-12 text-center text-gray-400 dark:text-gray-500 border-dashed border-2 border-gray-200 dark:border-gray-700 rounded-xl">
                            <p>Nenhum material adicionado.</p>
                        </div>
                    )}
                </div>
            </Card>
        )}

        {/* SETTINGS TAB */}
        {activeTab === "settings" && (
            <Card className="p-6 max-w-2xl">
                <h2 className="text-xl font-bold mb-6">Configurações da Turma</h2>
                <form onSubmit={handleSaveSettings} className="space-y-6">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Descrição / Ementa</label>
                        <textarea 
                            className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 p-3 h-32 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            placeholder="Descreva o conteúdo da turma, objetivos e informações importantes para os alunos..."
                            value={settings.description}
                            onChange={e => setSettings({...settings, description: e.target.value})}
                        />
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Essa informação ficará visível para os alunos.</p>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Plano de Ensino (PDF)</label>
                        <div className="flex items-center gap-4">
                            {settings.syllabusUrl ? (
                                <div className="flex items-center gap-2 p-2 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-lg border border-blue-100 dark:border-blue-900/40">
                                    <FileText className="w-5 h-5" />
                                    <a href={settings.syllabusUrl} target="_blank" rel="noreferrer" className="text-sm underline font-medium">
                                        Visualizar Plano de Ensino Atual
                                    </a>
                                    <button 
                                        type="button" 
                                        onClick={() => setSettings({...settings, syllabusUrl: ""})}
                                        className="ml-2 p-1 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded-full text-blue-500 dark:text-blue-300"
                                        title="Remover"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            ) : (
                                <div className="border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg p-4 w-full text-center hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors relative">
                                    <input 
                                        type="file" 
                                        accept=".pdf"
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                        onChange={handleSyllabusUpload}
                                        disabled={uploadingSyllabus}
                                    />
                                    <div className="flex flex-col items-center">
                                        <Upload className={`w-6 h-6 mb-1 ${uploadingSyllabus ? 'text-blue-500 animate-bounce' : 'text-gray-400 dark:text-gray-500'}`} />
                                        <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
                                            {uploadingSyllabus ? "Enviando..." : "Clique para enviar o PDF do Plano de Ensino"}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Input 
                            label="Horário das Aulas" 
                            placeholder="Ex: Seg e Qua, 19:00"
                            value={settings.schedule}
                            onChange={e => setSettings({...settings, schedule: e.target.value})}
                        />
                        <Input 
                            label="Sala / Local" 
                            placeholder="Ex: Bloco B, Sala 204"
                            value={settings.room}
                            onChange={e => setSettings({...settings, room: e.target.value})}
                        />
                        <div className="md:col-span-2">
                            <Input 
                                label="Nome do Professor (Exibição)" 
                                placeholder="Nome para exibição no card do aluno"
                                value={settings.teacherName}
                                onChange={e => setSettings({...settings, teacherName: e.target.value})}
                                minLength={5}
                                maxLength={100}
                            />
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Mínimo 5 caracteres. Apenas letras e espaços.</p>
                        </div>
                        <div className="md:col-span-2">
                            <Input 
                                label="Número Total de Aulas" 
                                type="number"
                                placeholder="Ex: 60"
                                value={settings.totalClasses}
                                onChange={e => setSettings({...settings, totalClasses: e.target.value})}
                                min={1}
                                max={365}
                                required
                            />
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Obrigatório para cálculo de frequência.</p>
                        </div>
                    </div>

                    <div className="pt-4 flex justify-between border-t border-gray-100 dark:border-gray-800 mt-8">
                        <Button 
                            type="button" 
                            variant="ghost" 
                            className="text-red-500 dark:text-red-300 hover:text-red-700 dark:hover:text-red-200 hover:bg-red-50 dark:hover:bg-red-900/20"
                            onClick={() => setIsDeleteModalOpen(true)}
                        >
                            <Trash2 className="w-4 h-4 mr-2" />
                            Excluir Turma
                        </Button>

                        <div className="flex gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleRepairUIDs}
                                isLoading={repairingUIDs}
                                className="border-orange-200 dark:border-orange-900/40 hover:bg-orange-50 dark:hover:bg-orange-900/20 text-orange-700 dark:text-orange-300"
                                title="Reparar UIDs dos Alunos (Sincronizar com dados do sistema)"
                            >
                                <Pencil className="w-4 h-4 mr-2" />
                                Reparar UIDs
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleRestoreFiles}
                                isLoading={restoringFiles}
                                className="border-blue-200 dark:border-blue-900/40 hover:bg-blue-50 dark:hover:bg-blue-900/20 text-blue-700 dark:text-blue-300"
                                title="Verificar e restaurar arquivos perdidos"
                            >
                                <RefreshCcw className="w-4 h-4 mr-2" />
                                Verificar Arquivos
                            </Button>
                            <Button type="submit" isLoading={savingSettings}>
                                Salvar Alterações
                            </Button>
                        </div>
                    </div>
                </form>
            </Card>
        )}
      </div>

      {/* MODAL: DELETE CLASS */}
      {isDeleteModalOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white dark:bg-gray-900 rounded-xl shadow-xl w-full max-w-md p-6 border border-gray-200 dark:border-gray-800">
                  <h3 className="text-lg font-bold mb-2 text-red-600">Excluir Turma</h3>
                  <p className="text-gray-600 dark:text-gray-300 mb-6">
                      Tem certeza que deseja excluir a turma <strong>{classData.className}</strong>? 
                      Esta ação não pode ser desfeita e todos os dados associados (alunos, sessões, materiais) serão perdidos.
                  </p>
                  <div className="flex justify-end gap-2">
                      <Button variant="ghost" onClick={() => setIsDeleteModalOpen(false)}>Cancelar</Button>
                      <Button 
                          onClick={handleDeleteClass}
                          isLoading={deleting}
                          variant="danger"
                      >
                          Sim, Excluir Turma
                      </Button>
                  </div>
              </div>
          </div>
      )}

      {/* MODAL: GRADE */}
      {isGradeModalOpen && selectedStudentForGrade && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white dark:bg-gray-900 rounded-xl shadow-xl w-full max-w-md p-6 border border-gray-200 dark:border-gray-800">
                  <h3 className="text-lg font-bold mb-2 text-gray-900 dark:text-gray-100">Lançar Nota</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">Estudante: <strong>{selectedStudentForGrade.name}</strong></p>
                  
                  <form onSubmit={handleSaveGrade} className="space-y-4">
                      <Input 
                          label="Título da Avaliação" 
                          required 
                          placeholder="Ex: Prova 1"
                          value={gradeForm.title}
                          onChange={e => setGradeForm({...gradeForm, title: e.target.value})}
                      />
                      <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Bimestre</label>
                          <select
                              className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 p-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                              value={gradeForm.term}
                              onChange={e => setGradeForm({...gradeForm, term: e.target.value})}
                          >
                              <option value="1º Bimestre">1º Bimestre</option>
                              <option value="2º Bimestre">2º Bimestre</option>
                              <option value="3º Bimestre">3º Bimestre</option>
                              <option value="4º Bimestre">4º Bimestre</option>
                              <option value="Exame Final">Exame Final</option>
                          </select>
                      </div>
                      <Input 
                          label="Nota (0-10)" 
                          type="number"
                          required 
                          min={0}
                          max={10}
                          step={0.1}
                          value={gradeForm.score}
                          onChange={e => setGradeForm({...gradeForm, score: e.target.value})}
                      />
                      <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Observação</label>
                          <textarea 
                              className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 p-3 h-24 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                              placeholder="Feedback para o aluno..."
                              value={gradeForm.observation}
                              onChange={e => setGradeForm({...gradeForm, observation: e.target.value})}
                          />
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                          <Button type="button" variant="ghost" onClick={() => setIsGradeModalOpen(false)}>Cancelar</Button>
                          <Button type="submit" isLoading={savingGrade}>Salvar</Button>
                      </div>
                  </form>
              </div>
          </div>
      )}

      {/* MODAL: ADD STUDENT */}
      {isAddStudentOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white dark:bg-gray-900 rounded-xl shadow-xl w-full max-w-md p-6 border border-gray-200 dark:border-gray-800">
                  <h3 className="text-lg font-bold mb-4 text-gray-900 dark:text-gray-100">Novo Estudante</h3>
                  <form onSubmit={handleAddStudent} className="space-y-4">
                      <Input 
                          label="Nome Completo" 
                          required 
                          value={newStudent.name}
                          onChange={e => setNewStudent({...newStudent, name: e.target.value})}
                      />
                      <Input 
                          label="Matrícula" 
                          required 
                          value={newStudent.matricula}
                          onChange={e => setNewStudent({...newStudent, matricula: e.target.value})}
                      />
                      <Input 
                          label="Email" 
                          type="email" 
                          value={newStudent.email}
                          placeholder="Opcional"
                          onChange={e => setNewStudent({...newStudent, email: e.target.value})}
                      />
                      <div className="flex justify-end gap-2 pt-2">
                          <Button type="button" variant="ghost" onClick={() => setIsAddStudentOpen(false)}>Cancelar</Button>
                          <Button type="submit">Salvar</Button>
                      </div>
                  </form>
              </div>
          </div>
      )}

      {/* MODAL: ADD MATERIAL */}
      {isAddMaterialOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white dark:bg-gray-900 rounded-xl shadow-xl w-full max-w-md p-6 border border-gray-200 dark:border-gray-800">
                  <h3 className="text-lg font-bold mb-4 text-gray-900 dark:text-gray-100">Adicionar Material</h3>
                  <form onSubmit={handleAddMaterial} className="space-y-4">
                      <Input 
                          label="Título" 
                          required 
                          value={newMaterial.title}
                          onChange={e => setNewMaterial({...newMaterial, title: e.target.value})}
                      />
                      <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tipo</label>
                          <select 
                              className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 p-2"
                              value={newMaterial.type}
                              onChange={e => setNewMaterial({...newMaterial, type: e.target.value as Material["type"]})}
                      >
                          <option value="pdf">PDF / Arquivo</option>
                          <option value="image">Imagem</option>
                              <option value="video">Vídeo</option>
                              <option value="link">Link</option>
                          </select>
                      </div>

                      {newMaterial.type === 'pdf' && (
                          <div className="border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg p-6 text-center hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                              <input 
                                  type="file" 
                                  accept=".pdf,.doc,.docx,.ppt,.pptx,.zip"
                                  className="hidden" 
                                  id="file-upload"
                                  onChange={handleFileUpload}
                                  disabled={uploading}
                              />
                              <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center">
                                  <Upload className={`w-8 h-8 mb-2 ${uploading ? 'text-blue-500 animate-bounce' : 'text-gray-400 dark:text-gray-500'}`} />
                                  <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                      {uploading ? "Enviando..." : "Clique para selecionar PDF ou Arquivo"}
                                  </span>
                                  <span className="text-xs text-gray-500 dark:text-gray-400 mt-1">Máx. 50MB</span>
                              </label>
                              {uploadProgress > 0 && uploadProgress < 100 && (
                                  <div className="w-full bg-gray-200 dark:bg-gray-800 rounded-full h-1.5 mt-4">
                                      <div className="bg-blue-600 h-1.5 rounded-full" style={{ width: `${uploadProgress}%` }}></div>
                                  </div>
                              )}
                          </div>
                      )}

                      <Input 
                          label="Data da Aula" 
                          type="date"
                          required
                          value={newMaterial.classDate}
                          onChange={e => setNewMaterial({...newMaterial, classDate: e.target.value})}
                      />
                      <Input 
                          label="URL / Arquivo (Simulado)" 
                          placeholder="http://..."
                          value={newMaterial.url}
                          onChange={e => setNewMaterial({...newMaterial, url: e.target.value})}
                      />
                      <Input 
                          label="Matrícula do Estudante (Opcional)" 
                          placeholder="Ex: 2026001 (Deixe vazio para todos)"
                          value={newMaterial.targetMatricula || ""}
                          onChange={e => setNewMaterial({...newMaterial, targetMatricula: e.target.value})}
                      />
                      <div className="flex items-center space-x-2">
                          <input 
                              type="checkbox" 
                              id="isVisible" 
                              checked={newMaterial.isVisible !== false}
                              onChange={e => setNewMaterial({...newMaterial, isVisible: e.target.checked})}
                              className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-gray-600 rounded accent-blue-600"
                          />
                          <label htmlFor="isVisible" className="text-sm text-gray-700 dark:text-gray-300">Visível para alunos</label>
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                          <Button type="button" variant="ghost" onClick={() => setIsAddMaterialOpen(false)}>Cancelar</Button>
                          <Button type="submit">Adicionar</Button>
                      </div>
                  </form>
              </div>
          </div>
      )}

      {/* MODAL: EDIT MATERIAL */}
      {isEditMaterialOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white dark:bg-gray-900 rounded-xl shadow-xl w-full max-w-md p-6 border border-gray-200 dark:border-gray-800">
                  <h3 className="text-lg font-bold mb-4 text-gray-900 dark:text-gray-100">Editar Material</h3>
                  <form onSubmit={handleUpdateMaterial} className="space-y-4">
                      <Input 
                          label="Título" 
                          required 
                          value={editMaterialForm.title}
                          onChange={e => setEditMaterialForm({...editMaterialForm, title: e.target.value})}
                      />
                      <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tipo</label>
                          <select 
                              className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 p-2"
                              value={editMaterialForm.type}
                              onChange={e => setEditMaterialForm({...editMaterialForm, type: e.target.value as Material["type"]})}
                      >
                          <option value="pdf">PDF / Arquivo</option>
                          <option value="image">Imagem</option>
                              <option value="video">Vídeo</option>
                              <option value="link">Link</option>
                          </select>
                      </div>

                      <Input 
                          label="Data da Aula" 
                          type="date"
                          required
                          value={editMaterialForm.classDate}
                          onChange={e => setEditMaterialForm({...editMaterialForm, classDate: e.target.value})}
                      />
                      <Input 
                          label="URL / Arquivo" 
                          placeholder="http://..."
                          value={editMaterialForm.url}
                          onChange={e => setEditMaterialForm({...editMaterialForm, url: e.target.value})}
                      />
                      <Input 
                          label="Matrícula do Estudante (Opcional)" 
                          placeholder="Ex: 2026001 (Deixe vazio para todos)"
                          value={editMaterialForm.targetMatricula || ""}
                          onChange={e => setEditMaterialForm({...editMaterialForm, targetMatricula: e.target.value})}
                      />
                      <div className="flex items-center space-x-2">
                          <input 
                              type="checkbox" 
                              id="isVisibleEdit" 
                              checked={editMaterialForm.isVisible !== false}
                              onChange={e => setEditMaterialForm({...editMaterialForm, isVisible: e.target.checked})}
                              className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-gray-600 rounded accent-blue-600"
                          />
                          <label htmlFor="isVisibleEdit" className="text-sm text-gray-700 dark:text-gray-300">Visível para alunos</label>
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                          <Button type="button" variant="ghost" onClick={() => setIsEditMaterialOpen(false)}>Cancelar</Button>
                          <Button type="submit" isLoading={savingMaterial}>Salvar Alterações</Button>
                      </div>
                  </form>
              </div>
          </div>
      )}
    </div>
  );
}
