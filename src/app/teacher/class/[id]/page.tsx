"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { 
  ArrowLeft, Users, FileText, BarChart2, Plus, Upload, 
  Trash2, File, Image as ImageIcon, Video, Link as LinkIcon, Settings, Eye, EyeOff
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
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
  Material 
} from "@/actions/teacher";
import Papa from "papaparse";

interface Student {
    name: string;
    matricula: string;
    email: string;
    uid?: string;
}

interface Analytics {
    attendanceRate: number;
    totalSessions: number;
    averageAttendance: number;
    history: { date: string; present: number; absent: number }[];
    distribution: { name: string; value: number }[];
}

export default function ClassDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const classId = params.id as string;

  const [activeTab, setActiveTab] = useState<"students" | "analytics" | "materials" | "settings">("students");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [classData, setClassData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [newMaterial, setNewMaterial] = useState({ title: "", type: "pdf" as any, url: "", targetMatricula: "", classDate: new Date().toISOString().split('T')[0], isVisible: true });
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > 50 * 1024 * 1024) {
          alert("O arquivo excede o limite de 50MB.");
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
          alert("Upload concluído com sucesso!");
      } catch (error) {
          console.error(error);
          alert("Erro ao fazer upload do arquivo.");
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
      totalClasses: "" // Added totalClasses
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Grades State
  const [isGradeModalOpen, setIsGradeModalOpen] = useState(false);
  const [selectedStudentForGrade, setSelectedStudentForGrade] = useState<Student | null>(null);
  const [gradeForm, setGradeForm] = useState({ title: "Atividade", score: "", observation: "" });
  const [savingGrade, setSavingGrade] = useState(false);

  const handleOpenGradeModal = (student: Student) => {
      setSelectedStudentForGrade(student);
      setGradeForm({ title: "Atividade", score: "", observation: "" });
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
              alert("Nota lançada com sucesso!");
              setIsGradeModalOpen(false);
              setGradeForm({ title: "Atividade", score: "", observation: "" });
          } else {
              const err = await res.json();
              alert(err.message || "Erro ao lançar nota.");
          }
      } catch (error) {
          console.error(error);
          alert("Erro de conexão.");
      } finally {
          setSavingGrade(false);
      }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    const data = await getClassDetails(classId);
    if (data) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const classData = data as any;
        setClassData(classData);
        setStudents((classData.students as Student[]) || []);
        setSettings({
            description: classData.description || "",
            schedule: classData.schedule || "",
            room: classData.room || "",
            teacherName: classData.teacherName || "",
            syllabus: classData.syllabus || { content: "", objectives: "", bibliographyBasic: "", bibliographyComplementary: "" },
            totalClasses: classData.totalClasses || ""
        });
    }
    
    // Load other data in parallel
    const stats = await getClassAnalytics(classId);
    setAnalytics(stats);

    const mats = await getMaterials(classId);
    setMaterials(mats);
    
    setLoading(false);
  }, [classId]);

  useEffect(() => {
    // eslint-disable-next-line
    loadData();
  }, [loadData]);

  // --- Student Handlers ---
  const handleAddStudent = async (e: React.FormEvent) => {
      e.preventDefault();
      const res = await addStudentToClass(classId, newStudent);
      if (res.success) {
          alert("Estudante adicionado com sucesso!");
          setStudents(prev => [...prev, { ...newStudent, uid: "temp-" + Date.now() }]); // Optimistic update
          setIsAddStudentOpen(false);
          setNewStudent({ name: "", matricula: "", email: "" });
          loadData(); // Refresh to be sure
      } else {
          alert("Erro ao adicionar estudante.");
      }
  };

  const handleCSVImport = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      
      setImporting(true);
      Papa.parse(file, {
          header: true,
          complete: async (results) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const parsedStudents = results.data.map((row: any) => ({
                  matricula: row.matricula || row.Matricula || row.ID,
                  name: row.name || row.Nome || row.nome,
                  email: row.email || row.Email
              })).filter((s: Student) => s.matricula && s.email);

              if (parsedStudents.length > 0) {
                  const res = await importStudentsFromCSV(classId, parsedStudents);
                  alert(`Importação concluída: ${res.results.length} processados.`);
                  loadData();
              } else {
                  alert("Nenhum estudante válido encontrado.");
              }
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
          } else {
              alert(res.message || "Erro ao remover estudante.");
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
      // Optimistic update
      setMaterials(prev => prev.map(m => m.id === materialId ? { ...m, isVisible: !currentStatus } : m));
      
      const res = await toggleMaterialVisibility(classId, materialId, !currentStatus, "teacher-123"); // Assuming teacher-123 or get real ID
      if (!res.success) {
          // Revert if failed
          setMaterials(prev => prev.map(m => m.id === materialId ? { ...m, isVisible: currentStatus } : m));
          alert("Erro ao alterar visibilidade.");
      }
  };

  // --- Settings Handler ---
  const handleSaveSettings = async (e: React.FormEvent) => {
      e.preventDefault();
      
      const total = Number(settings.totalClasses);
      if (!total || total < 1 || total > 365) {
          alert("O número total de aulas deve ser entre 1 e 365.");
          return;
      }

      setSavingSettings(true);
      const res = await updateClassSettings(classId, {
          ...settings,
          totalClasses: total // Ensure it's number
      });
      if (res.success) {
          alert("Configurações salvas com sucesso!");
      } else {
          alert("Erro ao salvar configurações.");
      }
      setSavingSettings(false);
  };

  const handleDeleteClass = async () => {
      setDeleting(true);
      const res = await deleteClass(classId);
      if (res.success) {
          router.push("/teacher");
      } else {
          alert(res.message || "Erro ao excluir turma.");
      }
      setDeleting(false);
  };

  if (loading) return <div className="p-8 text-center">Carregando dados da turma...</div>;
  if (!classData) return <div className="p-8 text-center text-red-500">Turma não encontrada ou erro ao carregar.</div>;

  return (
    <div className="p-8 max-w-7xl mx-auto min-h-screen bg-gray-50">
      {/* Header */}
      <header className="mb-8">
        <button onClick={() => router.back()} className="flex items-center text-gray-500 hover:text-gray-900 mb-4 transition-colors">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar para Dashboard
        </button>
        <div className="flex justify-between items-end">
            <div>
                <h1 className="text-3xl font-bold text-gray-900">{classData.className}</h1>
                <p className="text-gray-500">{students.length} Estudantes Matriculados</p>
            </div>
            <div className="flex gap-2">
                <Button variant={activeTab === "students" ? "primary" : "ghost"} onClick={() => setActiveTab("students")}>
                    <Users className="w-4 h-4 mr-2" /> Estudantes
                </Button>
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
                            <tr className="border-b text-gray-500 text-sm">
                                <th className="pb-3 pl-2">Nome</th>
                                <th className="pb-3">Matrícula</th>
                                <th className="pb-3">Email</th>
                                <th className="pb-3 text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {students.map((student, i) => (
                                <tr key={i} className="group hover:bg-gray-50">
                                    <td className="py-3 pl-2 font-medium">{student.name}</td>
                                    <td className="py-3 text-gray-500 font-mono text-sm">{student.matricula}</td>
                                    <td className="py-3 text-gray-500">{student.email}</td>
                                    <td className="py-3 text-right">
                                        <button 
                                            onClick={() => handleOpenGradeModal(student)}
                                            className="text-gray-400 hover:text-blue-500 p-1 mr-2"
                                            title="Lançar Nota"
                                        >
                                            <FileText className="w-4 h-4" />
                                        </button>
                                        <button 
                                            onClick={() => handleDeleteStudent(student.matricula)}
                                            className="text-gray-400 hover:text-red-500 p-1"
                                            title="Remover Estudante"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {students.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="py-8 text-center text-gray-400">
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
            <ClassReports classId={classId} />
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
                            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3 pl-1 flex items-center">
                                <span className="w-2 h-2 rounded-full bg-blue-400 mr-2"></span>
                                {date === "Sem data" ? "Materiais Gerais" : new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {mats.map((material) => (
                                    <div key={material.id} className="border rounded-xl p-4 hover:shadow-md transition-shadow bg-white flex items-start justify-between group">
                                        <div className="flex items-start">
                                            <div className={`p-2 rounded-lg mr-3 ${material.isVisible !== false ? "bg-blue-50 text-blue-600" : "bg-gray-100 text-gray-400"}`}>
                                                {material.type === 'pdf' && <File className="w-6 h-6" />}
                                                {material.type === 'image' && <ImageIcon className="w-6 h-6" />}
                                                {material.type === 'video' && <Video className="w-6 h-6" />}
                                                {material.type === 'link' && <LinkIcon className="w-6 h-6" />}
                                            </div>
                                            <div>
                                                <h4 className={`font-semibold line-clamp-1 ${material.isVisible !== false ? "text-gray-900" : "text-gray-500 italic"}`} title={material.title}>
                                                    {material.title} {material.isVisible === false && "(Oculto)"}
                                                </h4>
                                                <p className="text-xs text-gray-500 mt-1">
                                                    Adicionado em {new Date(material.createdAt).toLocaleDateString('pt-BR')}
                                                    {material.targetMatricula && (
                                                        <span className="ml-2 text-blue-600 bg-blue-50 px-1 py-0.5 rounded">
                                                            Para: {material.targetMatricula}
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button 
                                                onClick={() => handleToggleVisibility(material.id, material.isVisible !== false)}
                                                className="text-gray-400 hover:text-blue-500 p-1"
                                                title={material.isVisible !== false ? "Ocultar" : "Mostrar"}
                                            >
                                                {material.isVisible !== false ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                            </button>
                                            <button 
                                                onClick={() => handleDeleteMaterial(material.id)}
                                                className="text-gray-400 hover:text-red-500 p-1"
                                                title="Excluir"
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
                        <div className="col-span-full py-12 text-center text-gray-400 border-dashed border-2 rounded-xl">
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
                        <label className="block text-sm font-medium text-gray-700 mb-1">Descrição / Ementa</label>
                        <textarea 
                            className="w-full rounded-lg border border-gray-300 p-3 h-32 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            placeholder="Descreva o conteúdo da turma, objetivos e informações importantes para os alunos..."
                            value={settings.description}
                            onChange={e => setSettings({...settings, description: e.target.value})}
                        />
                        <p className="text-xs text-gray-500 mt-1">Essa informação ficará visível para os alunos.</p>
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
                            <p className="text-xs text-gray-500 mt-1">Mínimo 5 caracteres. Apenas letras e espaços.</p>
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
                            <p className="text-xs text-gray-500 mt-1">Obrigatório para cálculo de frequência.</p>
                        </div>
                    </div>

                    <div className="pt-4 flex justify-between border-t border-gray-100 mt-8">
                        <Button 
                            type="button" 
                            variant="ghost" 
                            className="text-red-500 hover:text-red-700 hover:bg-red-50"
                            onClick={() => setIsDeleteModalOpen(true)}
                        >
                            <Trash2 className="w-4 h-4 mr-2" />
                            Excluir Turma
                        </Button>

                        <Button type="submit" isLoading={savingSettings}>
                            Salvar Alterações
                        </Button>
                    </div>
                </form>
            </Card>
        )}
      </div>

      {/* MODAL: DELETE CLASS */}
      {isDeleteModalOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
                  <h3 className="text-lg font-bold mb-2 text-red-600">Excluir Turma</h3>
                  <p className="text-gray-600 mb-6">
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
              <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
                  <h3 className="text-lg font-bold mb-2">Lançar Nota</h3>
                  <p className="text-sm text-gray-500 mb-4">Estudante: <strong>{selectedStudentForGrade.name}</strong></p>
                  
                  <form onSubmit={handleSaveGrade} className="space-y-4">
                      <Input 
                          label="Título da Avaliação" 
                          required 
                          placeholder="Ex: Prova 1"
                          value={gradeForm.title}
                          onChange={e => setGradeForm({...gradeForm, title: e.target.value})}
                      />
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
                          <label className="block text-sm font-medium text-gray-700 mb-1">Observação</label>
                          <textarea 
                              className="w-full rounded-lg border border-gray-300 p-3 h-24 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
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
              <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
                  <h3 className="text-lg font-bold mb-4">Novo Estudante</h3>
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
              <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
                  <h3 className="text-lg font-bold mb-4">Adicionar Material</h3>
                  <form onSubmit={handleAddMaterial} className="space-y-4">
                      <Input 
                          label="Título" 
                          required 
                          value={newMaterial.title}
                          onChange={e => setNewMaterial({...newMaterial, title: e.target.value})}
                      />
                      <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Tipo</label>
                          <select 
                              className="w-full rounded-lg border border-gray-300 p-2"
                              value={newMaterial.type}
                              // eslint-disable-next-line @typescript-eslint/no-explicit-any
                              onChange={e => setNewMaterial({...newMaterial, type: e.target.value as any})}
                      >
                          <option value="pdf">PDF / Arquivo</option>
                          <option value="image">Imagem</option>
                              <option value="video">Vídeo</option>
                              <option value="link">Link</option>
                          </select>
                      </div>

                      {newMaterial.type === 'pdf' && (
                          <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:bg-gray-50 transition-colors">
                              <input 
                                  type="file" 
                                  accept=".pdf,.doc,.docx,.ppt,.pptx,.zip"
                                  className="hidden" 
                                  id="file-upload"
                                  onChange={handleFileUpload}
                                  disabled={uploading}
                              />
                              <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center">
                                  <Upload className={`w-8 h-8 mb-2 ${uploading ? 'text-blue-500 animate-bounce' : 'text-gray-400'}`} />
                                  <span className="text-sm font-medium text-gray-700">
                                      {uploading ? "Enviando..." : "Clique para selecionar PDF ou Arquivo"}
                                  </span>
                                  <span className="text-xs text-gray-500 mt-1">Máx. 50MB</span>
                              </label>
                              {uploadProgress > 0 && uploadProgress < 100 && (
                                  <div className="w-full bg-gray-200 rounded-full h-1.5 mt-4">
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
                              className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                          />
                          <label htmlFor="isVisible" className="text-sm text-gray-700">Visível para alunos</label>
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                          <Button type="button" variant="ghost" onClick={() => setIsAddMaterialOpen(false)}>Cancelar</Button>
                          <Button type="submit">Adicionar</Button>
                      </div>
                  </form>
              </div>
          </div>
      )}
    </div>
  );
}
