"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { 
    MapPin, CheckCircle, XCircle, Award, CreditCard, Loader2, 
    Bell, Download, FileText, Video, Image as ImageIcon, Link as LinkIcon, Calendar 
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { checkIn } from "@/actions/attendance";
import { getStudentData, getStudentMaterials } from "@/actions/student";
import { getSession } from "@/actions/auth";

export default function StudentDashboard() {
  const [accessCode, setAccessCode] = useState("");
  const [status, setStatus] = useState<"idle" | "locating" | "checking" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const [userData, setUserData] = useState<{
    name: string;
    xp: number;
    course?: string;
    period?: string;
    history: { id: string; className: string; date: string; xp: number }[];
  } | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [materials, setMaterials] = useState<any[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  
  // Session Loading State
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  // Notification State
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  // Download State
  const [downloading, setDownloading] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  // Notices & Events
  const [activeNotices, setActiveNotices] = useState<any[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<any[]>([]);

    useEffect(() => {
    const init = async () => {
        try {
            const session = await getSession();
            
            if (!session) {
                 setSessionError("Sessão expirada ou inválida.");
                 setLoadingSession(false);
                 return;
            }

            // Case-insensitive check and trim
            const currentRole = (session.role || "").toLowerCase().trim();

            if (currentRole !== "student") {
                 console.warn(`Invalid role: ${session.role} (normalized: ${currentRole}).`);
                 setSessionError(`Conta não autorizada. Papel atual: ${session.role}`);
                 setLoadingSession(false);
                 return;
            }
            
            setUserId(session.uid);
            
            // Parallel Fetch
            const [data, mats, notifs, noticesRes, eventsRes] = await Promise.all([
                getStudentData(session.uid),
                getStudentMaterials(session.uid),
                fetch("/api/v1/student/notifications").then(res => res.json()),
                fetch("/api/v1/notices/student").then(res => res.json()),
                fetch("/api/v1/events").then(res => res.json())
            ]);
            
            if (!data) {
                // Fallback for offline or missing doc
                setUserData({
                    name: session.name || "Estudante",
                    xp: 0,
                    course: "N/A",
                    period: "N/A",
                    history: []
                });
            } else {
                setUserData(data);
            }

            setMaterials(mats);
            setNotifications(notifs.data || []);
            setActiveNotices(noticesRes.data || []);
            setUpcomingEvents(eventsRes.data || []);
            
            // Auto-fill code from URL
            const code = searchParams.get("code");
            if (code && code.length === 6) setAccessCode(code);
            
            setLoadingSession(false);

        } catch (err) {
            console.error(err);
            setSessionError("Erro de conexão.");
            setLoadingSession(false);
        }
    };
    init();
  }, [router, searchParams]);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (accessCode.length !== 6 || !userId) return;

    setStatus("locating");
    setMessage("Obtendo localização...");

    if (!navigator.geolocation) {
      setStatus("error");
      setMessage("Geolocalização não suportada.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        setStatus("checking");
        setMessage("Validando presença...");
        
        try {
          const result = await checkIn({
              userId,
              accessCode,
              latitude: position.coords.latitude,
              longitude: position.coords.longitude
          });
          
          if (result.success) {
            setStatus("success");
            setMessage(result.message || "Presença Confirmada!");
            // Refresh data to show new XP
            const data = await getStudentData(userId);
            if (data) setUserData(data);
          } else {
            setStatus("error");
            setMessage(result.message || "Erro ao realizar check-in.");
          }
        } catch {
            setStatus("error");
            setMessage("Erro de conexão.");
        }
      },
      () => {
        setStatus("error");
        setMessage("Permissão de localização negada.");
      }
    );
  };

  const simulateDownload = (id: string) => {
      if (downloading) return;
      setDownloading(id);
      setProgress(0);
      
      const interval = setInterval(() => {
          setProgress(prev => {
              if (prev >= 100) {
                  clearInterval(interval);
                  setDownloading(null);
                  alert("Download concluído com sucesso!");
                  return 0;
              }
              return prev + 10;
          });
      }, 300);
  };

  if (loadingSession) {
      return (
          <div className="flex items-center justify-center min-h-screen">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              <p className="ml-2 text-gray-500">Carregando perfil...</p>
          </div>
      );
  }

  if (sessionError) {
      return (
          <div className="flex flex-col items-center justify-center min-h-screen p-4 text-center">
              <XCircle className="w-12 h-12 text-red-500 mb-4" />
              <h2 className="text-xl font-bold text-gray-900 mb-2">Erro de Acesso</h2>
              <p className="text-gray-600 mb-6">{sessionError}</p>
              <div className="flex gap-2">
                <Button onClick={() => window.location.reload()} variant="outline">Tentar Novamente</Button>
                <Button onClick={() => router.push("/")}>Voltar ao Login</Button>
              </div>
          </div>
      );
  }

  if (!userData) return null;

  return (
    <div className="space-y-6">
      {/* Header with Welcome and Notifications */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Olá, {userData.name.split(' ')[0]}! 👋</h1>
          <p className="text-gray-500">{userData.course || "Curso Superior"} • {userData.period || "1º Período"}</p>
        </div>
        
        <div className="flex items-center gap-4">
            <div className="bg-yellow-100 text-yellow-800 px-4 py-2 rounded-full font-bold flex items-center shadow-sm">
                <Award className="w-5 h-5 mr-2" />
                {userData.xp} XP
            </div>
            
            <div className="relative">
                <button 
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="p-3 bg-white rounded-full shadow-sm hover:shadow-md transition-shadow relative"
                >
                    <Bell className="w-6 h-6 text-gray-600" />
                    {notifications.length > 0 && (
                        <span className="absolute top-0 right-0 w-3 h-3 bg-red-500 rounded-full border-2 border-white"></span>
                    )}
                </button>
                
                <AnimatePresence>
                    {showNotifications && (
                        <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                            className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-gray-100 z-50 overflow-hidden"
                        >
                            <div className="p-3 border-b bg-gray-50 font-semibold text-gray-700 flex justify-between">
                                Notificações
                                <button onClick={() => setNotifications([])} className="text-xs text-blue-600 hover:underline">Limpar</button>
                            </div>
                            <div className="max-h-64 overflow-y-auto">
                                {notifications.length === 0 ? (
                                    <div className="p-4 text-center text-gray-400 text-sm">Nenhuma notificação nova.</div>
                                ) : (
                                    notifications.map(n => (
                                        <div key={n.id} className="p-3 border-b last:border-0 hover:bg-gray-50">
                                            <div className="flex justify-between items-start mb-1">
                                                <h4 className="font-semibold text-sm text-gray-900">{n.title}</h4>
                                                <span className="text-[10px] text-gray-400">{n.date}</span>
                                            </div>
                                            <p className="text-xs text-gray-600">{n.message}</p>
                                        </div>
                                    ))
                                )}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Column */}
          <div className="lg:col-span-2 space-y-6">
              
              {/* Check-in Card */}
              <Card className="border-blue-100 bg-gradient-to-br from-blue-50 to-white overflow-visible">
                <div className="p-6">
                    <h2 className="text-xl font-bold mb-4 text-blue-900 flex items-center">
                        <MapPin className="w-5 h-5 mr-2" /> Check-in de Presença
                    </h2>
                    <form onSubmit={handleCheckIn} className="space-y-4">
                    <div className="flex flex-col md:flex-row gap-4 items-center">
                        <div className="relative w-full">
                            <Input
                            value={accessCode}
                            onChange={(e) => {
                                setAccessCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                                if (status !== "idle") setStatus("idle");
                                setMessage("");
                            }}
                            placeholder="PIN da Aula"
                            className="text-center text-2xl tracking-[0.3em] font-mono h-14"
                            maxLength={6}
                            disabled={status === "checking" || status === "success"}
                            />
                        </div>
                        
                        <Button 
                            type="submit" 
                            className="w-full md:w-auto h-14 px-8 text-lg" 
                            disabled={accessCode.length !== 6 || (status !== "idle" && status !== "error")}
                            isLoading={status === "locating" || status === "checking"}
                        >
                            {status === "idle" && "Confirmar"}
                            {status === "locating" && "Localizando..."}
                            {status === "checking" && "Validando..."}
                            {status === "success" && "Sucesso!"}
                            {status === "error" && "Tentar"}
                        </Button>
                    </div>

                    {message && (
                        <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className={`text-center p-3 rounded-lg text-sm font-medium flex items-center justify-center gap-2 ${
                            status === "success" ? "bg-green-100 text-green-700" : 
                            status === "error" ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-600"
                        }`}
                        >
                        {status === "success" && <CheckCircle className="w-5 h-5" />}
                        {status === "error" && <XCircle className="w-5 h-5" />}
                        {message}
                        </motion.div>
                    )}
                    </form>
                </div>
              </Card>

              {/* NOTICES BOARD */}
              {activeNotices.length > 0 && (
                  <section className="space-y-4">
                      <h3 className="text-xl font-bold text-gray-900 flex items-center">
                          <Bell className="w-5 h-5 mr-2 text-blue-600" />
                          Mural de Recados
                      </h3>
                      <div className="space-y-4">
                          {activeNotices.map((notice) => {
                              const timeLeft = Math.ceil((new Date(notice.expirationDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
                              return (
                                  <Card key={notice.id} className="p-5 border-l-4 border-l-blue-500 bg-white hover:shadow-md transition-shadow relative overflow-hidden">
                                      <div className="flex justify-between items-start">
                                          <div className="flex-1">
                                              <h4 className="font-bold text-gray-900 text-lg mb-2">{notice.title}</h4>
                                              <p className="text-gray-600 whitespace-pre-wrap text-sm leading-relaxed">{notice.content}</p>
                                          </div>
                                          <div className="bg-blue-50 text-blue-700 text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap ml-4 shrink-0">
                                              {timeLeft > 0 ? `Expira em ${timeLeft} dias` : "Expira hoje"}
                                          </div>
                                      </div>
                                      <div className="mt-3 text-xs text-gray-400 flex items-center">
                                          <Calendar className="w-3 h-3 mr-1" />
                                          Publicado em {new Date(notice.startDate).toLocaleDateString()}
                                      </div>
                                  </Card>
                              );
                          })}
                      </div>
                  </section>
              )}

              {/* UPCOMING EVENTS CAROUSEL */}
              {upcomingEvents.length > 0 && (
                  <section className="space-y-4">
                      <h3 className="text-xl font-bold text-gray-900 flex items-center">
                          <Calendar className="w-5 h-5 mr-2 text-purple-600" />
                          Agenda Acadêmica
                      </h3>
                      <div className="relative group">
                          <div className="flex overflow-x-auto pb-4 gap-4 snap-x custom-scrollbar">
                              {upcomingEvents.map((event) => (
                                  <Card key={event.id} className="min-w-[280px] p-4 bg-white border-l-4 border-l-purple-500 hover:shadow-md transition-shadow snap-start">
                                      <div className="flex items-start gap-4">
                                          <div className="bg-purple-50 p-3 rounded-lg text-center min-w-[60px]">
                                              <span className="block text-xs font-bold text-purple-600 uppercase">
                                                  {new Date(event.date).toLocaleDateString('pt-BR', { month: 'short' })}
                                              </span>
                                              <span className="block text-xl font-bold text-purple-900">
                                                  {new Date(event.date).getDate()}
                                              </span>
                                          </div>
                                          <div>
                                              <h4 className="font-bold text-gray-900 line-clamp-1">{event.title}</h4>
                                              <p className="text-sm text-gray-600 mt-1 line-clamp-2">{event.description}</p>
                                              <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
                                                  <span className="flex items-center bg-gray-100 px-2 py-0.5 rounded-full">
                                                      {new Date(event.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                                  </span>
                                              </div>
                                          </div>
                                      </div>
                                  </Card>
                              ))}
                          </div>
                      </div>
                  </section>
              )}

              {/* Materials Section */}
              <section>
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xl font-bold text-gray-900">Material Didático</h3>
                    <button className="text-sm text-blue-600 font-medium hover:underline">Ver todos</button>
                </div>
                
                {materials.length === 0 ? (
                    <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
                        <FileText className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                        <p className="text-gray-500">Nenhum material disponível no momento.</p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                        {(Object.entries(materials.reduce((acc, mat) => {
                            const date = mat.classDate || "Geral";
                            if (!acc[date]) acc[date] = [];
                            acc[date].push(mat);
                            return acc;
                        }, {} as Record<string, any[]>)) as [string, any[]][]).sort((a, b) => b[0].localeCompare(a[0])).map(([date, items]) => (
                            <div key={date} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                <div className="bg-gray-50 px-4 py-2 border-b border-gray-100 flex items-center">
                                    <Calendar className="w-4 h-4 text-gray-400 mr-2" />
                                    <h4 className="text-sm font-bold text-gray-600 uppercase tracking-wide">
                                        {date === "Geral" ? "Materiais Gerais" : new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
                                    </h4>
                                </div>
                                <div className="divide-y divide-gray-100">
                                    {items.map((item: any) => (
                                        <div key={item.id} className="p-4 flex items-center hover:bg-gray-50 transition-colors group">
                                            <div className={`w-12 h-12 rounded-lg flex items-center justify-center mr-4 shrink-0 ${
                                                item.type === 'pdf' ? 'bg-red-50 text-red-600' : 
                                                item.type === 'image' ? 'bg-purple-50 text-purple-600' : 
                                                item.type === 'video' ? 'bg-blue-50 text-blue-600' : 'bg-gray-50 text-gray-600'
                                            }`}>
                                                {item.type === 'pdf' && <FileText className="w-6 h-6" />}
                                                {item.type === 'image' && <ImageIcon className="w-6 h-6" />}
                                                {item.type === 'video' && <Video className="w-6 h-6" />}
                                                {item.type === 'link' && <LinkIcon className="w-6 h-6" />}
                                            </div>
                                            
                                            <div className="flex-1 min-w-0 mr-4">
                                                <h5 className="font-semibold text-gray-900 truncate" title={item.title}>{item.title}</h5>
                                                <p className="text-sm text-gray-500 truncate">{item.className}</p>
                                            </div>

                                            <div className="flex items-center gap-2">
                                                <a 
                                                    href={item.url} 
                                                    target="_blank" 
                                                    rel="noopener noreferrer" 
                                                    className="px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                                                >
                                                    Visualizar
                                                </a>
                                                {item.type === 'pdf' && (
                                                    <button 
                                                        onClick={() => simulateDownload(item.id)}
                                                        className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 relative"
                                                        title="Download Offline (PDF apenas)"
                                                        disabled={downloading === item.id}
                                                    >
                                                        {downloading === item.id ? (
                                                            <div className="absolute inset-0 flex items-center justify-center">
                                                                <div className="w-4 h-4 border-2 border-gray-300 border-t-blue-600 rounded-full animate-spin"></div>
                                                            </div>
                                                        ) : (
                                                            <Download className="w-5 h-5" />
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
              </section>
          </div>

          {/* Sidebar Column */}
          <div className="space-y-6">
              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-4">
                <Card className="p-4 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-50 transition-colors border-l-4 border-l-purple-500" onClick={() => router.push("/student/id-card")}>
                    <CreditCard className="w-8 h-8 text-purple-500 mb-2" />
                    <span className="text-sm font-bold text-gray-700">Carteirinha Digital</span>
                </Card>
                <Card className="p-4 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-50 transition-colors border-l-4 border-l-orange-500">
                    <MapPin className="w-8 h-8 text-orange-500 mb-2" />
                    <span className="text-sm font-bold text-gray-700">Histórico de Frequência</span>
                </Card>
              </div>

              {/* Recent History */}
              <Card className="p-5">
                  <h3 className="font-bold text-gray-900 mb-4 flex items-center">
                      <Calendar className="w-5 h-5 mr-2 text-gray-500" />
                      Últimas Aulas
                  </h3>
                  <div className="space-y-4">
                    {userData.history.length === 0 ? (
                        <p className="text-gray-400 text-sm text-center py-4">Nenhuma presença registrada.</p>
                    ) : (
                        userData.history.map((item) => (
                            <div key={item.id} className="flex items-start pb-4 border-b last:border-0 last:pb-0 border-gray-100">
                                <div className="w-2 h-2 mt-2 rounded-full bg-green-500 mr-3 shrink-0"></div>
                                <div className="flex-1">
                                    <p className="font-medium text-sm text-gray-900">{item.className}</p>
                                    <p className="text-xs text-gray-500">{item.date}</p>
                                </div>
                                <span className="text-xs font-bold text-green-600 bg-green-50 px-2 py-1 rounded-full">+{item.xp} XP</span>
                            </div>
                        ))
                    )}
                  </div>
              </Card>

              {/* Progress Indicator (Mock) */}
              {downloading && (
                  <Card className="p-4 bg-gray-900 text-white shadow-xl fixed bottom-4 right-4 z-50 w-80 animate-in slide-in-from-bottom-5">
                      <div className="flex justify-between items-center mb-2">
                          <span className="text-sm font-medium">Baixando material...</span>
                          <span className="text-xs text-gray-400">{progress}%</span>
                      </div>
                      <div className="w-full bg-gray-700 rounded-full h-1.5">
                          <div 
                            className="bg-blue-500 h-1.5 rounded-full transition-all duration-300" 
                            style={{ width: `${progress}%` }}
                          ></div>
                      </div>
                  </Card>
              )}
          </div>
      </div>
    </div>
  );
}
