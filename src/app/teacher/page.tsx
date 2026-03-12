"use client";

import { useState, useEffect } from "react";
import { Plus, Users, Upload, Monitor, MapPin, MessageCircle, X, Settings, Trophy, Award, CheckCircle, XCircle, Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { createSession, getClasses, closeSession, ClassData, importStudentsFromCSV, createClass } from "@/actions/teacher";
import { getSession } from "@/actions/auth";
import Papa from "papaparse";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/contexts/ToastContext";

interface GeolocationErrorLike {
  code?: number;
  message?: string;
}

export default function TeacherDashboard() {
  const [loading, setLoading] = useState(true); // Initial loading true
  const [activeSession, setActiveSession] = useState<{ id: string; pin: string } | null>(null);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [useLocation, setUseLocation] = useState(false);
  const [sendWhatsApp, setSendWhatsApp] = useState(false);
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const router = useRouter();
  const { addToast } = useToast();
  
  // Session Summary Modal State
  const [sessionSummary, setSessionSummary] = useState<{
    totalStudents: number;
    presentCount: number;
    absentCount: number;
    presentStudents: { name: string; matricula: string }[];
    absentStudents: { name: string; matricula: string; totalAbsences: number }[];
    reportContent?: string;
  } | null>(null);

  // Create Class Modal State
  const [isCreateClassModalOpen, setIsCreateClassModalOpen] = useState(false);
  const [creatingClass, setCreatingClass] = useState(false);
  
  // Form Data matching the requested image layout
  const [formData, setFormData] = useState({
      name: "",
      subject: "",
      period: "2024.1",
      year: new Date().getFullYear(),
      gamification: {
          enabled: false,
          pointsPerAttendance: 10,
          badgesEnabled: true
      }
  });

  useEffect(() => {
    getSession().then(session => {
        if (session && (session.role === 'teacher' || session.role === 'TEACHER')) {
            setTeacherId(session.uid);
        } else {
            console.warn("No teacher session found");
            setLoading(false); // Stop loading if no session
        }
    });
  }, []);

  useEffect(() => {
    if (!teacherId) return;

    // Load classes
    // setLoading(true); // Removed to avoid sync setState warning
    getClasses(teacherId)
      .then(setClasses)
      .catch((err) => {
          console.error(err);
          addToast("Erro ao carregar turmas. Verifique sua conexão.", "error");
      })
      .finally(() => setLoading(false));
  }, [teacherId, addToast]);

  const handleStartSession = async (classId?: string) => {
    const targetClassId = classId || selectedClassId;
    if (!targetClassId) {
        addToast("Selecione uma turma primeiro.", "warning");
        return;
    }

    setLoading(true);
    let location = undefined;

    if (useLocation) {
        if (!("geolocation" in navigator)) {
             addToast("Geolocalização não suportada neste navegador. A sessão será criada sem validação.", "warning");
        } else {
            try {
                const position = await new Promise<GeolocationPosition>((resolve, reject) => {
                    navigator.geolocation.getCurrentPosition(resolve, reject, {
                        enableHighAccuracy: true,
                        timeout: 10000,
                        maximumAge: 0
                    });
                });
                location = {
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                };
            } catch (error: unknown) {
                const geoError = typeof error === "object" && error !== null
                  ? (error as GeolocationErrorLike)
                  : {};

                console.error("Erro detalhado de localização:", {
                    code: geoError.code,
                    message: geoError.message,
                });
                
                let msg = "Não foi possível obter sua localização.";
                if (geoError.code === 1) msg = "Permissão de localização negada.";
                else if (geoError.code === 2) msg = "Localização indisponível. Verifique seu GPS.";
                else if (geoError.code === 3) msg = "Tempo limite esgotado ao obter localização.";
                
                addToast(`${msg} A sessão será criada sem validação geográfica.`, "warning");
            }
        }
    }

    const { sessionId, pin } = await createSession(targetClassId, location, sendWhatsApp);
    setActiveSession({ id: sessionId, pin });
    setLoading(false);
    
    if (sendWhatsApp) {
        addToast("Sessão iniciada e mensagens de WhatsApp enviadas!", "success");
    } else {
        addToast("Sessão iniciada com sucesso!", "success");
    }
  };
  
  // Removed custom modal state
  // const [modalMessage, setModalMessage] = useState<{ title: string; message: string; type: "success" | "error" | "warning" } | null>(null);

  const handleCloseSession = async () => {
      if (!activeSession) return;
      
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res: any = await closeSession(activeSession.id);
      
      if (res && res.success) {
          setActiveSession(null);
          if (res.summary) {
              setSessionSummary({
                  ...res.summary,
                  reportContent: res.reportContent || ""
              });
          }
          if (res.warning) {
              addToast(res.message, "warning");
          } else {
              addToast("Aula finalizada com sucesso!", "success");
          }
      } else {
          addToast("Erro ao finalizar aula.", "error");
      }
  }

  const handleCreateClass = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!formData.name.trim()) return;
      if (!teacherId) {
          addToast("Sessão inválida. Faça login novamente.", "error");
          return;
      }

      setCreatingClass(true);
      // Call createClass with the full object
      const result = await createClass(teacherId, formData);
      
      if (result.success && result.class) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          setClasses(prev => [...prev, result.class as any]);
          setIsCreateClassModalOpen(false);
          // Reset form
          setFormData({
              name: "",
              subject: "",
              period: "2024.1",
              year: new Date().getFullYear(),
              gamification: { enabled: false, pointsPerAttendance: 10, badgesEnabled: true }
          });
          addToast("Turma criada com sucesso!", "success");
      } else {
          addToast(result.message || "Erro ao criar turma.", "error");
      }
      setCreatingClass(false);
  }

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>, classId: string) => {
      const file = e.target.files?.[0];
      if (!file) return;

      Papa.parse(file, {
          header: true,
          complete: async (results) => {
              const students = results.data.map((row: unknown) => {
                  const r = row as Record<string, string>;
                  return {
                    matricula: r.matricula || r.Matricula || r.ID,
                    name: r.name || r.Nome || r.nome,
                    email: r.email || r.Email
                  };
              }).filter(s => s.matricula && s.email); // Basic validation

              if (students.length === 0) {
                  addToast("Nenhum estudante válido encontrado no CSV. Verifique as colunas (matricula, name, email).", "warning");
                  return;
              }

              if (confirm(`Importar ${students.length} estudantes para esta turma?`)) {
                  try {
                    const res = await importStudentsFromCSV(classId, students);
                    addToast(`Importação concluída! ${res.results.length} processados.`, "success");
                    // Refresh classes
                    if (teacherId) getClasses(teacherId).then(setClasses);
                  } catch (err) {
                      console.error(err);
                      addToast("Erro na importação.", "error");
                  }
              }
          }
      });
      
      // Reset input
      e.target.value = "";
  }

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Dashboard</h1>
          <p className="text-gray-500 dark:text-gray-400">Gestão de Turmas e Presenças</p>
        </div>
        <ThemeToggle />
      </header>

      {activeSession && (
        <Card className="mb-8 border-green-200 dark:border-green-900/40 bg-green-50 dark:bg-green-950/30">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-xl font-bold text-green-900 dark:text-green-200">Sessão Ativa</h2>
              <p className="text-green-700 dark:text-green-300">PIN: <span className="font-mono text-2xl font-bold tracking-widest">{activeSession.pin}</span></p>
            </div>
            <div className="flex gap-4">
              <Button 
                variant="outline" 
                className="bg-white hover:bg-green-100 border-green-200 text-green-800 dark:bg-gray-900 dark:hover:bg-green-900/30 dark:border-green-900/40 dark:text-green-200"
                onClick={() => window.open(`/teacher/present/${activeSession.id}?pin=${activeSession.pin}`, "_blank")}
              >
                <Monitor className="w-4 h-4 mr-2" />
                Abrir Telão
              </Button>
              <Button variant="danger" onClick={handleCloseSession}>
                Encerrar
              </Button>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading && classes.length === 0 ? (
             <div className="col-span-full text-center py-12 text-gray-500 dark:text-gray-400">Carregando turmas...</div>
        ) : (
            <>
            {classes.map((cls) => (
            <Card key={cls.id} className={`hover:shadow-lg transition-shadow ${selectedClassId === cls.id ? 'ring-2 ring-blue-500' : ''}`} onClick={() => setSelectedClassId(cls.id)}>
              <div className="flex justify-between items-start mb-4">
                <div onClick={(e) => { e.stopPropagation(); router.push(`/teacher/class/${cls.id}`); }} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 -m-2 p-2 rounded-lg transition-colors flex-1">
                  <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                      {cls.name}
                      <Settings className="w-4 h-4 text-gray-400 dark:text-gray-500" />
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{cls.studentsCount} Estudantes</p>
                </div>
                <div className="bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300 p-2 rounded-lg ml-2">
                  <Users className="w-5 h-5" />
                </div>
              </div>
              
              <div className="space-y-2">
                 {!activeSession && (
                     <div className="p-2 bg-gray-50 dark:bg-gray-800/70 rounded-lg mb-2 space-y-2 border border-gray-200 dark:border-gray-700">
                        <label className="flex items-center text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={useLocation} 
                                onChange={(e) => setUseLocation(e.target.checked)}
                                className="mr-2 accent-blue-600"
                            />
                            <MapPin className="w-4 h-4 mr-1 text-gray-500 dark:text-gray-400" />
                            Exigir Localização
                        </label>
                        <label className="flex items-center text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={sendWhatsApp} 
                                onChange={(e) => setSendWhatsApp(e.target.checked)}
                                className="mr-2 accent-blue-600"
                            />
                            <MessageCircle className="w-4 h-4 mr-1 text-green-500" />
                            Notificar via WhatsApp
                        </label>
                     </div>
                 )}
                
                {!activeSession && (
                    <Button 
                        onClick={(e) => {
                            e.stopPropagation();
                            setSelectedClassId(cls.id);
                            handleStartSession(cls.id);
                        }} 
                        className="w-full"
                        isLoading={loading && selectedClassId === cls.id}
                    >
                        <Plus className="w-4 h-4 mr-2" />
                        Iniciar Chamada
                    </Button>
                )}
                
                <div className="flex gap-2">
                    <Button 
                        variant="outline" 
                        className="flex-1 text-xs"
                        onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/teacher/class/${cls.id}`);
                        }}
                    >
                        Gerenciar
                    </Button>
                    <div className="relative flex-1">
                        <input 
                            type="file" 
                            accept=".csv"
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            onChange={(e) => handleImportCSV(e, cls.id)}
                            onClick={(e) => e.stopPropagation()}
                        />
                        <Button variant="ghost" className="w-full text-xs text-gray-500 dark:text-gray-300 pointer-events-none border border-gray-200 dark:border-gray-700">
                            <Upload className="w-3 h-3 mr-2" />
                            CSV
                        </Button>
                    </div>
                </div>
              </div>
            </Card>
        ))}
            </>
        )}

        {/* Create Class Card */}
        <Card 
            className="flex flex-col items-center justify-center border-dashed border-2 border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-400 dark:text-gray-500 min-h-[200px] hover:border-blue-300 dark:hover:border-blue-500 hover:text-blue-500 dark:hover:text-blue-400 cursor-pointer transition-colors"
            onClick={() => setIsCreateClassModalOpen(true)}
        >
          <Plus className="w-8 h-8 mb-2" />
          <span className="font-bold">Criar Nova Turma</span>
        </Card>
      </div>

      {/* Custom Message Modal - Removed in favor of Toast */}
      
      {/* Create Class Modal - Full Form */}
      {isCreateClassModalOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white dark:bg-gray-900 rounded-xl shadow-xl w-full max-w-lg overflow-hidden max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-gray-800">
                  <div className="flex justify-between items-center p-4 border-b border-gray-200 dark:border-gray-800">
                      <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">Nova Turma</h3>
                      <button onClick={() => setIsCreateClassModalOpen(false)} className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200">
                          <X className="w-5 h-5" />
                      </button>
                  </div>
                  <form onSubmit={handleCreateClass} className="p-6 space-y-4">
                      {/* Name */}
                      <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nome da Turma *</label>
                          <Input 
                              placeholder="Ex: Turma A - Manhã" 
                              value={formData.name}
                              onChange={(e) => setFormData({...formData, name: e.target.value})}
                              required
                              autoFocus
                          />
                      </div>

                      {/* Subject */}
                      <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Disciplina *</label>
                          <Input 
                              placeholder="Ex: Matemática" 
                              value={formData.subject}
                              onChange={(e) => setFormData({...formData, subject: e.target.value})}
                              required
                          />
                      </div>

                      {/* Period & Year */}
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Período *</label>
                              <Input 
                                  placeholder="2024.1" 
                                  value={formData.period}
                                  onChange={(e) => setFormData({...formData, period: e.target.value})}
                                  required
                              />
                          </div>
                          <div>
                              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ano *</label>
                              <Input 
                                  type="number" 
                                  value={formData.year}
                                  onChange={(e) => setFormData({...formData, year: Number(e.target.value)})}
                                  required
                              />
                          </div>
                      </div>

                      {/* Divider */}
                      <hr className="border-gray-100 dark:border-gray-800 my-4" />

                      {/* Gamification Section */}
                      <div>
                          <h3 className="font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2 mb-3">
                              <Trophy className="w-4 h-4 text-yellow-500" />
                              Configurações de Gamificação
                          </h3>
                          
                          <div className="bg-gray-50 dark:bg-gray-800/70 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
                              <label className="flex items-center space-x-2 cursor-pointer mb-2">
                                  <input 
                                      type="checkbox" 
                                      checked={formData.gamification.enabled}
                                      onChange={e => setFormData({
                                          ...formData, 
                                          gamification: { ...formData.gamification, enabled: e.target.checked }
                                      })}
                                      className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4 accent-blue-600"
                                  />
                                  <span className="text-sm font-medium text-gray-900 dark:text-gray-100">Habilitar Gamificação</span>
                              </label>

                              <AnimatePresence>
                                  {formData.gamification.enabled && (
                                      <motion.div 
                                          initial={{ opacity: 0, height: 0 }}
                                          animate={{ opacity: 1, height: "auto" }}
                                          exit={{ opacity: 0, height: 0 }}
                                          className="space-y-3 pl-6 border-l-2 border-gray-200 dark:border-gray-700 mt-2 overflow-hidden"
                                      >
                                          <div>
                                              <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Pontos por Presença</label>
                                              <Input 
                                                  type="number" 
                                                  min={0} 
                                                  value={formData.gamification.pointsPerAttendance}
                                                  onChange={e => setFormData({
                                                      ...formData,
                                                      gamification: { ...formData.gamification, pointsPerAttendance: Number(e.target.value) }
                                                  })}
                                                  className="bg-white dark:bg-gray-900 h-8"
                                              />
                                          </div>
                                          
                                          <label className="flex items-center space-x-2 cursor-pointer">
                                              <input 
                                                  type="checkbox" 
                                                  checked={formData.gamification.badgesEnabled}
                                                  onChange={e => setFormData({
                                                      ...formData, 
                                                      gamification: { ...formData.gamification, badgesEnabled: e.target.checked }
                                                  })}
                                                  className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4 accent-blue-600"
                                              />
                                              <span className="text-sm text-gray-700 dark:text-gray-300 flex items-center gap-1">
                                                  <Award className="w-3 h-3" /> Permitir Badges
                                              </span>
                                          </label>
                                      </motion.div>
                                  )}
                              </AnimatePresence>
                          </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-4 border-t mt-4">
                          <Button type="button" variant="ghost" onClick={() => setIsCreateClassModalOpen(false)}>
                              Cancelar
                          </Button>
                          <Button type="submit" isLoading={creatingClass}>
                              Salvar Turma
                          </Button>
                      </div>
                  </form>
              </div>
          </div>
      )}

      {/* Session Summary Modal */}
      {sessionSummary && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setSessionSummary(null)}>
              <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl max-w-lg w-full max-h-[85vh] overflow-y-auto border border-gray-200 dark:border-gray-800" onClick={e => e.stopPropagation()}>
                  <div className="p-6 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center">
                      <div>
                          <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">Resumo da Aula</h2>
                          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                              {sessionSummary.presentCount} presentes · {sessionSummary.absentCount} ausentes · {sessionSummary.totalStudents} total
                          </p>
                      </div>
                      <button onClick={() => setSessionSummary(null)} className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-200">
                          <X className="w-5 h-5" />
                      </button>
                  </div>

                  <div className="p-6 space-y-6">
                      {/* Present Students */}
                      <div>
                          <h3 className="text-sm font-semibold text-green-700 dark:text-green-300 flex items-center gap-2 mb-3">
                              <CheckCircle className="w-4 h-4" />
                              Presentes ({sessionSummary.presentCount})
                          </h3>
                          {sessionSummary.presentStudents.length > 0 ? (
                              <div className="space-y-1">
                                  {sessionSummary.presentStudents.map((s, i) => (
                                      <div key={i} className="flex justify-between items-center py-1.5 px-3 bg-green-50 dark:bg-green-900/20 rounded-lg text-sm">
                                          <span className="font-medium text-gray-800 dark:text-gray-100">{s.name}</span>
                                          <span className="text-gray-500 dark:text-gray-400 font-mono text-xs">{s.matricula}</span>
                                      </div>
                                  ))}
                              </div>
                          ) : (
                              <p className="text-sm text-gray-400 dark:text-gray-500 italic">Nenhum aluno presente.</p>
                          )}
                      </div>

                      {/* Absent Students */}
                      <div>
                          <h3 className="text-sm font-semibold text-red-700 dark:text-red-300 flex items-center gap-2 mb-3">
                              <XCircle className="w-4 h-4" />
                              Ausentes ({sessionSummary.absentCount})
                          </h3>
                          {sessionSummary.absentStudents.length > 0 ? (
                              <div className="space-y-1">
                                  {sessionSummary.absentStudents.map((s, i) => (
                                      <div key={i} className="flex justify-between items-center py-1.5 px-3 bg-red-50 dark:bg-red-900/20 rounded-lg text-sm">
                                          <div>
                                              <span className="font-medium text-gray-800 dark:text-gray-100">{s.name}</span>
                                              <span className="text-gray-500 dark:text-gray-400 font-mono text-xs ml-2">{s.matricula}</span>
                                          </div>
                                          <span className="text-red-600 dark:text-red-300 font-semibold text-xs bg-red-100 dark:bg-red-900/30 px-2 py-0.5 rounded-full">
                                              {s.totalAbsences} {s.totalAbsences === 1 ? 'falta' : 'faltas'}
                                          </span>
                                      </div>
                                  ))}
                              </div>
                          ) : (
                              <p className="text-sm text-green-600 dark:text-green-300 italic">🎉 Todos presentes!</p>
                          )}
                      </div>
                  </div>

                  <div className="p-4 border-t border-gray-200 dark:border-gray-800 flex justify-end gap-3">
                      {sessionSummary.reportContent && (
                          <Button
                              variant="outline"
                              onClick={() => {
                                  const blob = new Blob([sessionSummary.reportContent!], { type: "text/plain;charset=utf-8" });
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement("a");
                                  a.href = url;
                                  a.download = `relatorio_presenca_${new Date().toISOString().slice(0, 10)}.txt`;
                                  a.click();
                                  URL.revokeObjectURL(url);
                              }}
                          >
                              <Download className="w-4 h-4 mr-2" />
                              Baixar Relatório
                          </Button>
                      )}
                      <Button onClick={() => setSessionSummary(null)}>Fechar</Button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}
