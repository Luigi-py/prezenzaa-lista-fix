"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { 
  ArrowLeft, Users, FileText, BarChart2, Plus, Upload, 
  Trash2, File, Image as ImageIcon, Video, Link as LinkIcon, Settings
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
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
  Material 
} from "@/actions/teacher";
import Papa from "papaparse";
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend 
} from "recharts";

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
  const [newMaterial, setNewMaterial] = useState({ title: "", type: "pdf" as any, url: "" });

  // Settings State
  const [settings, setSettings] = useState({ description: "", schedule: "", room: "" });
  const [savingSettings, setSavingSettings] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const data = await getClassDetails(classId);
    if (data) {
        setClassData(data);
        setStudents((data.students as Student[]) || []);
        setSettings({
            description: data.description || "",
            schedule: data.schedule || "",
            room: data.room || ""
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
          alert("Aluno adicionado com sucesso!");
          setStudents(prev => [...prev, { ...newStudent, uid: "temp-" + Date.now() }]); // Optimistic update
          setIsAddStudentOpen(false);
          setNewStudent({ name: "", matricula: "", email: "" });
          loadData(); // Refresh to be sure
      } else {
          alert("Erro ao adicionar aluno.");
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
                  alert("Nenhum aluno válido encontrado.");
              }
              setImporting(false);
          }
      });
      e.target.value = "";
  };

  // --- Material Handlers ---
  const handleAddMaterial = async (e: React.FormEvent) => {
      e.preventDefault();
      const res = await addMaterial(classId, newMaterial);
      if (res.success && res.material) {
          setMaterials(prev => [res.material!, ...prev]);
          setIsAddMaterialOpen(false);
          setNewMaterial({ title: "", type: "pdf", url: "" });
      }
  };

  const handleDeleteMaterial = async (id: string) => {
      if (confirm("Tem certeza que deseja excluir este material?")) {
          await deleteMaterial(classId, id);
          setMaterials(prev => prev.filter(m => m.id !== id));
      }
  };

  // --- Settings Handler ---
  const handleSaveSettings = async (e: React.FormEvent) => {
      e.preventDefault();
      setSavingSettings(true);
      const res = await updateClassSettings(classId, settings);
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
                <p className="text-gray-500">{students.length} Alunos Matriculados</p>
            </div>
            <div className="flex gap-2">
                <Button variant={activeTab === "students" ? "primary" : "ghost"} onClick={() => setActiveTab("students")}>
                    <Users className="w-4 h-4 mr-2" /> Alunos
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
                    <h2 className="text-xl font-bold">Lista de Alunos</h2>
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
                            Adicionar Aluno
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
                                        <button className="text-gray-400 hover:text-red-500 p-1">
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {students.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="py-8 text-center text-gray-400">
                                        Nenhum aluno cadastrado.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>
        )}

        {/* ANALYTICS TAB */}
        {activeTab === "analytics" && analytics && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="p-6">
                    <h3 className="text-lg font-bold mb-4">Tendência de Presença</h3>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={analytics.history}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="date" />
                                <YAxis />
                                <Tooltip />
                                <Line type="monotone" dataKey="present" stroke="#3b82f6" strokeWidth={2} name="Presentes" />
                                <Line type="monotone" dataKey="absent" stroke="#ef4444" strokeWidth={2} name="Ausentes" />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                <Card className="p-6">
                    <h3 className="text-lg font-bold mb-4">Taxa de Presença Geral</h3>
                    <div className="h-64 flex items-center justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={analytics.distribution}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={60}
                                    outerRadius={80}
                                    paddingAngle={5}
                                    dataKey="value"
                                >
                                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                                    {analytics.distribution.map((entry: any, index: number) => (
                                        <Cell key={`cell-${index}`} fill={index === 0 ? "#22c55e" : "#ef4444"} />
                                    ))}
                                </Pie>
                                <Tooltip />
                                <Legend verticalAlign="bottom" height={36}/>
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                    <div className="text-center mt-[-40px]">
                        <p className="text-3xl font-bold text-gray-900">{analytics.attendanceRate}%</p>
                        <p className="text-sm text-gray-500">Comparecimento Médio</p>
                    </div>
                </Card>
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

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {materials.map((material) => (
                        <div key={material.id} className="border rounded-xl p-4 hover:shadow-md transition-shadow bg-white flex items-start justify-between group">
                            <div className="flex items-start">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg mr-3">
                                    {material.type === 'pdf' && <File className="w-6 h-6" />}
                                    {material.type === 'image' && <ImageIcon className="w-6 h-6" />}
                                    {material.type === 'video' && <Video className="w-6 h-6" />}
                                    {material.type === 'link' && <LinkIcon className="w-6 h-6" />}
                                </div>
                                <div>
                                    <h4 className="font-semibold text-gray-900 line-clamp-1" title={material.title}>{material.title}</h4>
                                    <p className="text-xs text-gray-500 mt-1">
                                        {new Date(material.createdAt).toLocaleDateString()}
                                    </p>
                                </div>
                            </div>
                            <button 
                                onClick={() => handleDeleteMaterial(material.id)}
                                className="text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                                <Trash2 className="w-4 h-4" />
                            </button>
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

      {/* MODAL: ADD STUDENT */}
      {isAddStudentOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
                  <h3 className="text-lg font-bold mb-4">Novo Aluno</h3>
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
                          required 
                          value={newStudent.email}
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
                              <option value="pdf">PDF</option>
                              <option value="image">Imagem</option>
                              <option value="video">Vídeo</option>
                              <option value="link">Link</option>
                          </select>
                      </div>
                      <Input 
                          label="URL / Arquivo (Simulado)" 
                          placeholder="http://..."
                          value={newMaterial.url}
                          onChange={e => setNewMaterial({...newMaterial, url: e.target.value})}
                      />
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
