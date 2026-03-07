"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { MapPin, CheckCircle, XCircle, Award, CreditCard, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { checkIn } from "@/actions/attendance";
import { getStudentData } from "@/actions/student";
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
    history: { id: string; className: string; date: string; xp: number }[];
  } | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const init = async () => {
        const session = await getSession();
        if (!session || session.role !== "student") {
            router.push("/");
            return;
        }
        setUserId(session.uid);
        
        const data = await getStudentData(session.uid);
        setUserData(data);

        // Auto-fill code from URL
        const code = searchParams.get("code");
        if (code) setAccessCode(code);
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
            setUserData(data);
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

  if (!userData) {
      return (
          <div className="flex items-center justify-center min-h-screen">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
      );
  }

  return (
    <div className="p-4 space-y-6">
      <header className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Olá, {userData.name.split(' ')[0]}! 👋</h1>
          <p className="text-sm text-gray-500">Engenharia de Software</p>
        </div>
        <div className="bg-yellow-100 text-yellow-800 px-3 py-1 rounded-full text-xs font-bold flex items-center">
          <Award className="w-3 h-3 mr-1" />
          {userData.xp} XP
        </div>
      </header>

      <Card className="border-blue-100 bg-blue-50/50">
        <h2 className="text-lg font-semibold mb-4 text-blue-900">Check-in Rápido</h2>
        <form onSubmit={handleCheckIn} className="space-y-4">
          <div className="relative">
            <Input
              value={accessCode}
              onChange={(e) => {
                setAccessCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                if (status !== "idle") setStatus("idle");
                setMessage("");
              }}
              placeholder="000000"
              className="text-center text-3xl tracking-[0.5em] font-mono h-16"
              maxLength={6}
              disabled={status === "checking" || status === "success"}
            />
          </div>
          
          <Button 
            type="submit" 
            className="w-full" 
            disabled={accessCode.length !== 6 || (status !== "idle" && status !== "error")}
            isLoading={status === "locating" || status === "checking"}
          >
            {status === "idle" && "Confirmar Presença"}
            {status === "locating" && "Localizando..."}
            {status === "checking" && "Validando..."}
            {status === "success" && "Sucesso!"}
            {status === "error" && "Tentar Novamente"}
          </Button>

          {message && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className={`text-center text-sm font-medium ${
                status === "success" ? "text-green-600" : 
                status === "error" ? "text-red-600" : "text-gray-500"
              }`}
            >
              {status === "success" && <CheckCircle className="inline w-4 h-4 mr-1" />}
              {status === "error" && <XCircle className="inline w-4 h-4 mr-1" />}
              {message}
            </motion.p>
          )}
        </form>
      </Card>

      <div className="grid grid-cols-2 gap-4">
        <Card className="p-4 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-50 transition-colors" onClick={() => router.push("/student/id-card")}>
          <CreditCard className="w-8 h-8 text-purple-500 mb-2" />
          <span className="text-sm font-medium">Carteirinha</span>
        </Card>
        <Card className="p-4 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-50 transition-colors">
          <MapPin className="w-8 h-8 text-orange-500 mb-2" />
          <span className="text-sm font-medium">Histórico</span>
        </Card>
      </div>

      <section>
        <h3 className="font-semibold text-gray-900 mb-3">Últimas Aulas</h3>
        <div className="space-y-3">
          {userData.history.length === 0 ? (
              <p className="text-gray-400 text-sm text-center py-4">Nenhuma presença registrada ainda.</p>
          ) : (
              userData.history.map((item) => (
                <div key={item.id} className="flex items-center p-3 bg-white rounded-xl border border-gray-100 shadow-sm">
                  <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center text-green-600 font-bold text-xs mr-3">
                    {item.className.substring(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-sm">{item.className}</p>
                    <p className="text-xs text-gray-400">{item.date}</p>
                  </div>
                  <span className="text-xs font-bold text-green-600">+{item.xp} XP</span>
                </div>
              ))
          )}
        </div>
      </section>
    </div>
  );
}
