"use client";

import { useState, useEffect } from "react";
import { Plus, Users, Upload, Monitor, MapPin, MessageCircle, X, Settings } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { createSession, getClasses, closeSession, ClassData, importStudentsFromCSV, createClass } from "@/actions/teacher";
import Papa from "papaparse";
import { useRouter } from "next/navigation";

export default function TeacherDashboard() {
  const [loading, setLoading] = useState(false);
  const [activeSession, setActiveSession] = useState<{ id: string; pin: string } | null>(null);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [useLocation, setUseLocation] = useState(false);
  const [sendWhatsApp, setSendWhatsApp] = useState(false);
  const router = useRouter();
  
  // Create Class Modal State
  const [isCreateClassModalOpen, setIsCreateClassModalOpen] = useState(false);
  const [newClassName, setNewClassName] = useState("");
  const [creatingClass, setCreatingClass] = useState(false);

  useEffect(() => {
    // Load classes
    setLoading(true);
    getClasses("teacher-123")
      .then(setClasses)
      .catch((err) => {
          console.error(err);
          alert("Erro ao carregar turmas. Verifique sua conexão.");
      })
      .finally(() => setLoading(false));
  }, []);

  const handleStartSession = async (classId?: string) => {
    const targetClassId = classId || selectedClassId;
    if (!targetClassId) {
        alert("Selecione uma turma primeiro.");
        return;
    }

    setLoading(true);
    let location = undefined;

    if (useLocation) {
        if (!("geolocation" in navigator)) {
             alert("Geolocalização não suportada neste navegador. A sessão será criada sem validação.");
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
            } catch (error: any) {
                console.error("Erro detalhado de localização:", {
                    code: error.code,
                    message: error.message,
                });
                
                let msg = "Não foi possível obter sua localização.";
                if (error.code === 1) msg = "Permissão de localização negada.";
                else if (error.code === 2) msg = "Localização indisponível. Verifique seu GPS.";
                else if (error.code === 3) msg = "Tempo limite esgotado ao obter localização.";
                
                alert(`${msg} A sessão será criada sem validação geográfica.`);
            }
        }
    }

    const { sessionId, pin } = await createSession(targetClassId, location, sendWhatsApp);
    setActiveSession({ id: sessionId, pin });
    setLoading(false);
  };
  
  const handleCloseSession = async () => {
      if (!activeSession) return;
      await closeSession(activeSession.id);
      setActiveSession(null);
  }

  const handleCreateClass = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newClassName.trim()) return;

      setCreatingClass(true);
      const result = await createClass("teacher-123", newClassName);
      
      if (result.success && result.class) {
          setClasses(prev => [...prev, result.class!]);
          setIsCreateClassModalOpen(false);
          setNewClassName("");
      } else {
          alert(result.message || "Erro ao criar turma.");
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
                  alert("Nenhum aluno válido encontrado no CSV. Verifique as colunas (matricula, name, email).");
                  return;
              }

              if (confirm(`Importar ${students.length} alunos para esta turma?`)) {
                  try {
                    const res = await importStudentsFromCSV(classId, students);
                    alert(`Importação concluída! ${res.results.length} processados.`);
                    // Refresh classes
                    getClasses("teacher-123").then(setClasses);
                  } catch (err) {
                      console.error(err);
                      alert("Erro na importação.");
                  }
              }
          }
      });
      
      // Reset input
      e.target.value = "";
  }

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <header className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-500">Gestão de Turmas e Presenças</p>
        </div>
      </header>

      {activeSession && (
        <Card className="mb-8 border-green-200 bg-green-50">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-xl font-bold text-green-900">Sessão Ativa</h2>
              <p className="text-green-700">PIN: <span className="font-mono text-2xl font-bold tracking-widest">{activeSession.pin}</span></p>
            </div>
            <div className="flex gap-4">
              <Button 
                variant="outline" 
                className="bg-white hover:bg-green-100 border-green-200 text-green-800"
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
             <div className="col-span-full text-center py-12 text-gray-500">Carregando turmas...</div>
        ) : (
            <>
            {classes.map((cls) => (
            <Card key={cls.id} className={`hover:shadow-lg transition-shadow ${selectedClassId === cls.id ? 'ring-2 ring-blue-500' : ''}`} onClick={() => setSelectedClassId(cls.id)}>
              <div className="flex justify-between items-start mb-4">
                <div onClick={(e) => { e.stopPropagation(); router.push(`/teacher/class/${cls.id}`); }} className="cursor-pointer hover:bg-gray-50 -m-2 p-2 rounded-lg transition-colors flex-1">
                  <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      {cls.name}
                      <Settings className="w-4 h-4 text-gray-400" />
                  </h3>
                  <p className="text-sm text-gray-500">{cls.studentsCount} Alunos</p>
                </div>
                <div className="bg-blue-100 text-blue-800 p-2 rounded-lg ml-2">
                  <Users className="w-5 h-5" />
                </div>
              </div>
              
              <div className="space-y-2">
                 {!activeSession && (
                     <div className="p-2 bg-gray-50 rounded-lg mb-2 space-y-2">
                        <label className="flex items-center text-sm text-gray-700 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={useLocation} 
                                onChange={(e) => setUseLocation(e.target.checked)}
                                className="mr-2"
                            />
                            <MapPin className="w-4 h-4 mr-1 text-gray-500" />
                            Exigir Localização
                        </label>
                        <label className="flex items-center text-sm text-gray-700 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={sendWhatsApp} 
                                onChange={(e) => setSendWhatsApp(e.target.checked)}
                                className="mr-2"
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
                        <Button variant="ghost" className="w-full text-xs text-gray-500 pointer-events-none border border-gray-200">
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
            className="flex flex-col items-center justify-center border-dashed border-2 border-gray-200 bg-gray-50 text-gray-400 min-h-[200px] hover:border-blue-300 hover:text-blue-500 cursor-pointer transition-colors"
            onClick={() => setIsCreateClassModalOpen(true)}
        >
          <Plus className="w-8 h-8 mb-2" />
          <span className="font-bold">Criar Nova Turma</span>
        </Card>
      </div>

      {/* Create Class Modal */}
      {isCreateClassModalOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                  <div className="flex justify-between items-center p-4 border-b">
                      <h3 className="text-lg font-bold">Nova Turma</h3>
                      <button onClick={() => setIsCreateClassModalOpen(false)} className="text-gray-500 hover:text-gray-700">
                          <X className="w-5 h-5" />
                      </button>
                  </div>
                  <form onSubmit={handleCreateClass} className="p-4 space-y-4">
                      <Input 
                          label="Nome da Turma" 
                          placeholder="Ex: Inteligência Artificial" 
                          value={newClassName}
                          onChange={(e) => setNewClassName(e.target.value)}
                          required
                          autoFocus
                      />
                      <div className="flex justify-end gap-2 pt-2">
                          <Button type="button" variant="ghost" onClick={() => setIsCreateClassModalOpen(false)}>
                              Cancelar
                          </Button>
                          <Button type="submit" isLoading={creatingClass}>
                              Criar Turma
                          </Button>
                      </div>
                  </form>
              </div>
          </div>
      )}
    </div>
  );
}
