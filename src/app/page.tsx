"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { User, GraduationCap, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { login, loginWithGoogle } from "@/actions/auth";
import { auth, googleProvider, signInWithPopup } from "@/lib/firebase-client";
import Link from "next/link";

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

    try {
        const result = await login(role, identifier, codeOrPassword, matricula);
        console.log("Login result:", result);
        
        if (result.success) {
            console.log("Login successful. Redirecting...");
            if (role === "student") {
                router.push("/student");
            } else {
                router.push("/teacher");
            }
        } else {
            console.warn("Login failed:", result.message);
            alert(result.message || "Login falhou.");
        }
    } catch (error) {
        console.error("Login exception:", error);
        alert("Erro ao conectar com o servidor.");
    } finally {
        setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
      try {
          setLoading(true);
          
          if (!auth || !googleProvider) {
              throw new Error("Configuração do Firebase ausente (API Key). Contate o administrador.");
          }

          // 1. Sign in with Google on Client
          const result = await signInWithPopup(auth, googleProvider);
          const user = result.user;
          const idToken = await user.getIdToken();

          // 2. Send Token to Server
          const serverResult = await loginWithGoogle(idToken);

          if (serverResult.success) {
              router.push("/student"); // Default to student dashboard
          } else {
              alert(serverResult.message || "Falha no login com Google.");
          }

      } catch (error: any) {
          console.error("Google Login Error:", error);
          if (error.code === 'auth/popup-closed-by-user') {
              // Ignore
          } else {
              alert("Erro ao conectar com Google: " + error.message);
          }
      } finally {
          setLoading(false);
      }
  };

  return (
    <div className="min-h-screen w-full bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <img 
              src="https://coreva-normal.trae.ai/api/ide/v1/text_to_image?prompt=modern%20logo%20mark%20location%20pin%20shape%20with%20inner%20checkmark%2C%20semi-circular%20clock%20dial%20upper%20half%2C%20signal%20strokes%20right%20side%2C%20blue%20to%20cyan%20to%20green%20gradient%2C%20white%20background%2C%20minimal%20vector%20style&image_size=square" 
              alt="Prezenzaa Logo" 
              className="w-24 h-24 object-contain"
            />
          </div>
          <h1 className="text-4xl font-bold tracking-tighter text-gray-900 mb-2">Prezenzaa</h1>
          <p className="text-gray-500">Sua presença, organizada</p>
          <p className="text-xs text-gray-400 mt-2">v1.1.1-2026.3</p>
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
            Estudante
          </button>
          <button
            type="button"
            onClick={() => setRole("teacher")}
            className={`flex-1 flex items-center justify-center py-2.5 text-sm font-medium rounded-lg transition-all ${
              role === "teacher" ? "bg-white text-blue-600 shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <GraduationCap className="w-4 h-4 mr-2" />
            Professor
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
                    <Input name="email" label="E-mail" type="email" placeholder="student@demo.com" required autoFocus />
                    <Input name="matricula" label="Matrícula (Opcional se já cadastrado)" placeholder="Obrigatório no 1º acesso" />
                    <Input name="password" label="Senha" type="password" placeholder="••••••••" required />
                    
                    <div className="flex justify-end">
                        <Link href="/forgot-password" className="text-xs text-blue-600 hover:underline">
                            Esqueci minha senha
                        </Link>
                    </div>

                    <div className="text-center text-sm text-gray-500 my-2">- OU -</div>
                    <Button 
                        type="button" 
                        variant="outline" 
                        className="w-full bg-white hover:bg-gray-50 text-gray-700 border-gray-300"
                        onClick={handleGoogleLogin}
                        disabled={loading}
                    >
                        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-4 h-4 mr-2" alt="Google" />
                        Entrar com Google
                    </Button>
                  </>
                ) : (
                  <>
                    <Input name="email" label="E-mail Institucional" type="email" placeholder="teacher@demo.com" required autoFocus />
                    <Input name="password" label="Senha" type="password" placeholder="••••••••" required />
                    <div className="flex justify-end">
                        <Link href="/forgot-password" className="text-xs text-blue-600 hover:underline">
                            Esqueci minha senha
                        </Link>
                    </div>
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
