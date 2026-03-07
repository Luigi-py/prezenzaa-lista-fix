"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { User, GraduationCap, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { login } from "@/actions/auth";

export default function LoginPage() {
  const [role, setRole] = useState<"student" | "teacher">("student");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const formData = new FormData(e.currentTarget as HTMLFormElement);
    let identifier = "";
    let codeOrPassword = "";
    let matricula = "";

    if (role === "student") {
        identifier = formData.get("email") as string;
        codeOrPassword = formData.get("password") as string;
        matricula = formData.get("matricula") as string;
    } else {
        identifier = formData.get("email") as string;
        codeOrPassword = formData.get("password") as string;
    }

    const result = await login(role, identifier, codeOrPassword, matricula);
    
    if (result.success) {
        if (role === "student") {
            // If student logged in with a class code, pass it to the dashboard via URL
            const params = new URLSearchParams();
            if (codeOrPassword) params.set("code", codeOrPassword);
            router.push(`/student?${params.toString()}`);
        } else {
            router.push("/teacher");
        }
    } else {
        alert(result.message || "Login falhou.");
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen w-full bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold tracking-tighter text-gray-900 mb-2">Prezenzaa</h1>
          <p className="text-gray-500">Autonomous Attendance Protocol</p>
        </div>

        <div className="flex bg-gray-200 p-1 rounded-xl mb-6">
          <button
            type="button"
            onClick={() => setRole("student")}
            className={`flex-1 flex items-center justify-center py-2.5 text-sm font-medium rounded-lg transition-all ${
              role === "student" ? "bg-white text-blue-600 shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <User className="w-4 h-4 mr-2" />
            Student
          </button>
          <button
            type="button"
            onClick={() => setRole("teacher")}
            className={`flex-1 flex items-center justify-center py-2.5 text-sm font-medium rounded-lg transition-all ${
              role === "teacher" ? "bg-white text-blue-600 shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <GraduationCap className="w-4 h-4 mr-2" />
            Teacher
          </button>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={role}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            <Card>
              <form onSubmit={handleLogin} className="space-y-4">
                {role === "student" ? (
                  <>
                    <Input name="email" label="Email" type="email" placeholder="aluno@exemplo.com" required autoFocus />
                    <Input name="matricula" label="Matrícula (Opcional se já cadastrado)" placeholder="Obrigatório no 1º acesso" />
                    <Input name="password" label="Senha" type="password" placeholder="••••••••" required />
                    <div className="text-center text-sm text-gray-500 my-2">- OU -</div>
                    <Button 
                        type="button" 
                        variant="outline" 
                        className="w-full bg-white hover:bg-gray-50 text-gray-700 border-gray-300"
                        onClick={() => alert("Login com Google em breve!")}
                    >
                        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-4 h-4 mr-2" alt="Google" />
                        Entrar com Google
                    </Button>
                  </>
                ) : (
                  <>
                    <Input name="email" label="Email Institucional" type="email" placeholder="prof@prezenzaa.com" required autoFocus />
                    <Input name="password" label="Senha" type="password" placeholder="••••••••" required />
                  </>
                )}

                <Button type="submit" className="w-full" isLoading={loading}>
                  {role === "student" ? "Entrar" : "Acessar Dashboard"}
                  {!loading && <ArrowRight className="ml-2 w-4 h-4" />}
                </Button>

                {role === "student" && (
                  <div className="mt-4 pt-4 border-t border-gray-100 text-center">
                    <p className="text-xs text-gray-400">
                      Ao entrar, sua localização será verificada.
                    </p>
                  </div>
                )}
              </form>
            </Card>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
