"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Mail, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { auth, sendPasswordResetEmail } from "@/lib/firebase-client";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const router = useRouter();

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const formData = new FormData(e.currentTarget as HTMLFormElement);
    const email = formData.get("email") as string;

    try {
        await sendPasswordResetEmail(auth, email);
        setSuccess(true);
    } catch (error: any) {
        console.error("Reset Password Error:", error);
        let message = "Erro ao enviar e-mail. Tente novamente.";
        
        if (error.code === 'auth/user-not-found') {
            message = "Este e-mail não está cadastrado.";
        } else if (error.code === 'auth/invalid-email') {
            message = "E-mail inválido.";
        }
        
        alert(message);
    } finally {
        setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-gray-50 dark:bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
            <img
              src="https://coreva-normal.trae.ai/api/ide/v1/text_to_image?prompt=modern%20logo%20mark%20location%20pin%20shape%20with%20inner%20checkmark%2C%20semi-circular%20clock%20dial%20upper%20half%2C%20signal%20strokes%20right%20side%2C%20blue%20to%20cyan%20to%20green%20gradient%2C%20white%20background%2C%20minimal%20vector%20style&image_size=square"
              alt="Prezenzaa Logo"
              className="w-20 h-20 object-contain"
            />
          </div>
          <h1 className="text-3xl font-bold tracking-tighter text-gray-900 dark:text-gray-100 mb-2">Recuperar Senha</h1>
          <p className="text-gray-500 dark:text-gray-400">Digite seu e-mail para receber as instruções</p>
        </div>

        <Card>
            {success ? (
                <div className="text-center py-6">
                    <div className="flex justify-center mb-4">
                        <CheckCircle className="w-16 h-16 text-green-500 dark:text-green-400" />
                    </div>
                    <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100 mb-2">E-mail enviado!</h2>
                    <p className="text-gray-600 dark:text-gray-400 mb-6">
                        Verifique sua caixa de entrada e siga as instruções para redefinir sua senha.
                    </p>
                    <Link href="/">
                        <Button variant="outline" className="w-full">
                            Voltar para o Login
                        </Button>
                    </Link>
                </div>
            ) : (
                <form onSubmit={handleReset} className="space-y-4">
                    <Input
                        name="email"
                        label="E-mail Cadastrado"
                        type="email"
                        placeholder="seu.email@exemplo.com"
                        required
                        autoFocus
                        icon={<Mail className="w-4 h-4 text-gray-400 dark:text-gray-500" />}
                    />

                    <Button type="submit" className="w-full" isLoading={loading}>
                        Enviar Link de Recuperação
                    </Button>

                    <div className="pt-2">
                        <Link href="/">
                            <Button type="button" variant="ghost" className="w-full text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100">
                                <ArrowLeft className="w-4 h-4 mr-2" />
                                Voltar para Login
                            </Button>
                        </Link>
                    </div>
                </form>
            )}
        </Card>
      </div>
    </div>
  );
}
