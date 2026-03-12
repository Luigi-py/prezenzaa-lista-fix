"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { 
    MapPin, CheckCircle, XCircle, Award, CreditCard, Loader2, 
    Bell, FileText, Calendar 
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { checkIn } from "@/actions/attendance";
import { getStudentData, getStudentMaterials } from "@/actions/student";
import { getSession } from "@/actions/auth";
import { useToast } from "@/contexts/ToastContext";
import { resolveStudentDisplayName } from "@/lib/student-name";

interface StudentDashboardData {
  name: string;
  xp: number;
  course?: string;
  period?: string;
  history: { id: string; className: string; date: string; xp: number }[];
}

interface StudentMaterial {
  id: string;
  title?: string;
  type?: string;
  url?: string;
  className?: string;
  classDate?: string;
  createdAt?: string;
}

interface StudentNotification {
  id: string;
  title: string;
  message: string;
  date: string;
}

interface StudentNotice {
  id: string;
  title: string;
  content: string;
  startDate: string;
  expirationDate: string;
}

interface StudentEvent {
  id: string;
  title: string;
  description: string;
  date: string;
}

const getArrayData = <T,>(value: unknown): T[] => Array.isArray(value) ? (value as T[]) : [];

export default function StudentDashboard() {
  const { addToast } = useToast();
  const [accessCode, setAccessCode] = useState("");
  const [status, setStatus] = useState<"idle" | "locating" | "checking" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const [userData, setUserData] = useState<StudentDashboardData | null>(null);
  const [materials, setMaterials] = useState<StudentMaterial[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  
  // Session Loading State
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  // Notification State
  const [notifications, setNotifications] = useState<StudentNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  // Notices & Events
  const [activeNotices, setActiveNotices] = useState<StudentNotice[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<StudentEvent[]>([]);

    useEffect(() => {
    const init = async () => {
        try {
            const session = await getSession();
            
            if (!session) {
                 // Fallback for demo if session fails or is not present in this context
                 // This allows UI dev without auth in some cases, or handle gracefully
                 // For now, if no session, we redirect to login, but since this is a protected route, 
                 // middleware should catch it. If we are here, something is wrong with session retrieval.
                 // Let's retry or redirect.
                 console.warn("Session retrieval returned null.");
                 // Instead of erroring immediately, let's try to fetch public data or redirect.
                 setSessionError("Sessão expirada ou inválida.");
                 setLoadingSession(false);
                 return;
            }

            // Case-insensitive check and trim
            const currentRole = (session.role || "").toUpperCase().trim();

            if (currentRole !== "STUDENT") {
                 console.warn(`Invalid role: ${session.role} (normalized: ${currentRole}).`);
                 setSessionError(`Conta não autorizada. Papel atual: ${session.role}`);
                 setLoadingSession(false);
                 return;
            }
            
            setUserId(session.uid);
            
            // Parallel Fetch
            // Wrap in try-catch individually to prevent one failure from blocking all
            const fetchData = async () => {
                const [data, mats, notifs, noticesRes, eventsRes] = await Promise.all([
                    getStudentData(session.uid).catch(() => null),
                    getStudentMaterials(session.uid).catch(() => []),
                    fetch("/api/v1/student/notifications").then(res => res.json()).catch(() => ({ data: [] })),
                    fetch("/api/v1/notices/student").then(res => res.json()).catch(() => ({ data: [] })),
                    fetch("/api/v1/events").then(res => res.json()).catch(() => ({ data: [] }))
                ]);
                
                if (!data) {
                    setUserData({
                        name: resolveStudentDisplayName({
                            candidates: [session.name],
                            matricula: (session as { matricula?: string })?.matricula,
                            neutralFallback: "Estudante"
                        }),
                        xp: 0,
                        course: "N/A",
                        period: "N/A",
                        history: []
                    });
                } else {
                    setUserData(data);
                }

                setMaterials(getArrayData<StudentMaterial>(mats));
                setNotifications(getArrayData<StudentNotification>(notifs.data));
                setActiveNotices(getArrayData<StudentNotice>(noticesRes.data));
                setUpcomingEvents(getArrayData<StudentEvent>(eventsRes.data));
            };

            await fetchData();
            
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

  const doCheckIn = async (latitude?: number, longitude?: number) => {
    setStatus("checking");
    setMessage("Validando presença...");

    try {
      const result = await checkIn({
          userId: userId!,
          accessCode,
          latitude,
          longitude
      });

      if (result.success) {
        setStatus("success");
        setMessage(result.message || "Presença Confirmada!");
        // Show informative toast if location was not captured
        if (result.locationCaptured === false) {
          addToast("Presença registrada sem geolocalização. IP registrado como alternativa.", "info");
        }
        // Refresh data to show new XP
        const data = await getStudentData(userId!);
        if (data) setUserData(data);
      } else {
        setStatus("error");
        setMessage(result.message || "Erro ao realizar check-in.");
      }
    } catch {
        setStatus("error");
        setMessage("Erro de conexão.");
    }
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (accessCode.length !== 6 || !userId) return;

    setStatus("locating");
    setMessage("Obtendo localização...");

    if (!navigator.geolocation) {
      // Geolocation API not available — proceed without location
      console.warn("[CHECK-IN] Geolocation API not supported. Proceeding without location.");
      await doCheckIn();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        await doCheckIn(position.coords.latitude, position.coords.longitude);
      },
      async () => {
        // Permission denied or error — proceed without location (fallback)
        console.warn("[CHECK-IN] Geolocation permission denied. Proceeding with IP fallback.");
        setMessage("Localização indisponível. Registrando com IP...");
        await doCheckIn();
      },
      { timeout: 10000, maximumAge: 60000 }
    );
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
        <div className="flex items-center gap-3">
          <div className="bg-blue-50 dark:bg-blue-900/30 p-2 rounded-xl">
            <img 
                src="https://upload.wikimedia.org/wikipedia/commons/c/c3/Python-logo-notext.svg" 
                alt="Python" 
                className="w-10 h-10"
            />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Olá, {userData.name.split(' ')[0]}! 👋</h1>
            <p className="text-gray-500 dark:text-gray-400">{userData.course || "Curso Superior"} • {userData.period || "1º Período"}</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
            <ThemeToggle />
            
            <div className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 px-4 py-2 rounded-full font-bold flex items-center shadow-sm">
                <Award className="w-5 h-5 mr-2" />
                {userData.xp} XP
            </div>
            
            <div className="relative">
                <button 
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="p-3 bg-white dark:bg-gray-900 rounded-full shadow-sm ring-1 ring-gray-200 dark:ring-gray-800 hover:shadow-md transition-shadow relative"
                >
                    <Bell className="w-6 h-6 text-gray-600 dark:text-gray-300" />
                    {notifications.length > 0 && (
                        <span className="absolute top-0 right-0 w-3 h-3 bg-red-500 rounded-full border-2 border-white dark:border-gray-900"></span>
                    )}
                </button>
                
                <AnimatePresence>
                    {showNotifications && (
                        <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                            className="absolute right-0 mt-2 w-80 bg-white dark:bg-gray-900 rounded-xl shadow-xl border border-gray-100 dark:border-gray-800 z-50 overflow-hidden"
                        >
                            <div className="p-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/70 font-semibold text-gray-700 dark:text-gray-200 flex justify-between">
                                Notificações
                                <button onClick={() => setNotifications([])} className="text-xs text-blue-600 hover:underline">Limpar</button>
                            </div>
                            <div className="max-h-64 overflow-y-auto">
                                {notifications.length === 0 ? (
                                    <div className="p-4 text-center text-gray-400 dark:text-gray-500 text-sm">Nenhuma notificação nova.</div>
                                ) : (
                                    notifications.map(n => (
                                        <div key={n.id} className="p-3 border-b border-gray-100 dark:border-gray-800 last:border-0 hover:bg-gray-50 dark:hover:bg-gray-800/70">
                                            <div className="flex justify-between items-start mb-1">
                                                <h4 className="font-semibold text-sm text-gray-900 dark:text-gray-100">{n.title}</h4>
                                                <span className="text-[10px] text-gray-400 dark:text-gray-500">{n.date}</span>
                                            </div>
                                            <p className="text-xs text-gray-600 dark:text-gray-300">{n.message}</p>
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
              <Card className="border-blue-100 dark:border-blue-900/40 bg-gradient-to-br from-blue-50 to-white dark:from-blue-950/40 dark:to-gray-900 overflow-visible">
                <div className="p-6">
                    <h2 className="text-xl font-bold mb-4 text-blue-900 dark:text-blue-200 flex items-center">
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
                            status === "success" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300" : 
                            status === "error" ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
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
                      <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100 flex items-center">
                          <Bell className="w-5 h-5 mr-2 text-blue-600" />
                          Mural de Recados
                      </h3>
                      <div className="space-y-4">
                          {activeNotices.map((notice) => {
                              const timeLeft = Math.ceil((new Date(notice.expirationDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
                              return (
                                  <Card key={notice.id} className="p-5 border-l-4 border-l-blue-500 bg-white dark:bg-gray-900 hover:shadow-md transition-shadow relative overflow-hidden">
                                      <div className="flex justify-between items-start">
                                          <div className="flex-1">
                                              <h4 className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-2">{notice.title}</h4>
                                              <p className="text-gray-600 dark:text-gray-300 whitespace-pre-wrap text-sm leading-relaxed">{notice.content}</p>
                                          </div>
                                          <div className="bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap ml-4 shrink-0">
                                              {timeLeft > 0 ? `Expira em ${timeLeft} dias` : "Expira hoje"}
                                          </div>
                                      </div>
                                      <div className="mt-3 text-xs text-gray-400 dark:text-gray-500 flex items-center">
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
                      <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100 flex items-center">
                          <Calendar className="w-5 h-5 mr-2 text-purple-600" />
                          Agenda Acadêmica
                      </h3>
                      <div className="relative group">
                          <div className="flex overflow-x-auto pb-4 gap-4 snap-x custom-scrollbar">
                              {upcomingEvents.map((event) => (
                                  <Card key={event.id} className="min-w-[280px] p-4 bg-white dark:bg-gray-900 border-l-4 border-l-purple-500 hover:shadow-md transition-shadow snap-start">
                                      <div className="flex items-start gap-4">
                                          <div className="bg-purple-50 dark:bg-purple-900/30 p-3 rounded-lg text-center min-w-[60px]">
                                              <span className="block text-xs font-bold text-purple-600 uppercase">
                                                  {new Date(event.date).toLocaleDateString('pt-BR', { month: 'short' })}
                                              </span>
                                              <span className="block text-xl font-bold text-purple-900 dark:text-purple-200">
                                                  {new Date(event.date).getDate()}
                                              </span>
                                          </div>
                                          <div>
                                              <h4 className="font-bold text-gray-900 dark:text-gray-100 line-clamp-1">{event.title}</h4>
                                              <p className="text-sm text-gray-600 dark:text-gray-300 mt-1 line-clamp-2">{event.description}</p>
                                              <div className="flex items-center gap-2 mt-2 text-xs text-gray-500 dark:text-gray-400">
                                                  <span className="flex items-center bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full">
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

              {/* Materials Section (Notification Only) */}
              <section>
                {materials.length > 0 && (
                    <Card 
                        className="bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 p-4 flex items-center justify-between cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
                        onClick={() => router.push("/student/materials")}
                    >
                        <div className="flex items-center">
                            <div className="bg-blue-500 text-white p-2 rounded-lg mr-3">
                                <FileText className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="font-bold text-blue-900 dark:text-blue-200">Novos Materiais Disponíveis</h3>
                                <p className="text-sm text-blue-700 dark:text-blue-300">Você tem {materials.length} materiais didáticos para acessar.</p>
                            </div>
                        </div>
                        <div className="text-blue-500 dark:text-blue-300">
                            <span className="text-sm font-medium hover:underline">Acessar Pasta &rarr;</span>
                        </div>
                    </Card>
                )}
              </section>
          </div>

          {/* Sidebar Column */}
          <div className="space-y-6">
              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-4">
                <Card className="p-4 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors border-l-4 border-l-purple-500" onClick={() => router.push("/student/id-card")}>
                    <CreditCard className="w-8 h-8 text-purple-500 mb-2" />
                    <span className="text-sm font-bold text-gray-700 dark:text-gray-200">Carteirinha Digital</span>
                </Card>
                <Card className="p-4 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors border-l-4 border-l-orange-500">
                    <MapPin className="w-8 h-8 text-orange-500 mb-2" />
                    <span className="text-sm font-bold text-gray-700 dark:text-gray-200">Histórico de Frequência</span>
                </Card>
              </div>

              {/* Recent History */}
              <Card className="p-5">
                  <h3 className="font-bold text-gray-900 dark:text-gray-100 mb-4 flex items-center">
                      <Calendar className="w-5 h-5 mr-2 text-gray-500 dark:text-gray-400" />
                      Últimas Aulas
                  </h3>
                  <div className="space-y-4">
                    {userData.history.length === 0 ? (
                        <p className="text-gray-400 dark:text-gray-500 text-sm text-center py-4">Nenhuma presença registrada.</p>
                    ) : (
                        userData.history.map((item) => (
                            <div key={item.id} className="flex items-start pb-4 border-b last:border-0 last:pb-0 border-gray-100 dark:border-gray-800">
                                <div className="w-2 h-2 mt-2 rounded-full bg-green-500 mr-3 shrink-0"></div>
                                <div className="flex-1">
                                    <p className="font-medium text-sm text-gray-900 dark:text-gray-100">{item.className}</p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">{item.date}</p>
                                </div>
                                <span className="text-xs font-bold text-green-600 dark:text-green-300 bg-green-50 dark:bg-green-900/30 px-2 py-1 rounded-full">+{item.xp} XP</span>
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
