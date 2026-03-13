"use client";

import { useState, useEffect } from "react";
import { User, Bell, Lock, Globe, Moon, Sun, Save, CheckCircle, Upload, ShieldCheck, ShieldOff } from "lucide-react";
import { useTheme } from "next-themes";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { motion } from "framer-motion";
import { getStudentData, updateStudentProfile } from "@/actions/student";
import { getSession } from "@/actions/auth";

type ThemePreference = "light" | "dark" | "system";

const normalizeThemePreference = (value?: string): ThemePreference => {
    if (value === "light" || value === "dark" || value === "system") {
        return value;
    }

    return "system";
};

export default function SettingsPage() {
    const { theme, setTheme } = useTheme();
    const [activeTab, setActiveTab] = useState("profile");
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState("");
    const [userData, setUserData] = useState<any>(null);
    const [notifications, setNotifications] = useState({
        email: true,
        whatsapp: false
    });
    const [preferences, setPreferences] = useState({
        theme: "system" as ThemePreference,
        language: "pt-BR"
    });
    const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
    const [courses] = useState(["Engenharia de Software", "Ciência da Computação", "Sistemas de Informação", "Direito", "Administração", "Bacharelado em Inteligência Artificial"]);

    useEffect(() => {
        const loadData = async () => {
            const session = await getSession();
            if (session?.uid) {
                const data = await getStudentData(session.uid);
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                setUserData(data || { name: session.name, email: (session as any).email, course: "" });

                if (data && data.notifications) {
                    setNotifications(data.notifications);
                }
                if (data && data.preferences) {
                    const nextTheme = normalizeThemePreference(data.preferences.theme);
                    setPreferences({
                        theme: nextTheme,
                        language: data.preferences.language || "pt-BR"
                    });
                    // Apply theme from Firestore only on initial load.
                    // Using [] as dependency prevents this from re-running and
                    // overwriting the user's in-session theme selection.
                    setTheme(nextTheme);
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    if (typeof (data.preferences as any).twoFactorEnabled === "boolean") {
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        setTwoFactorEnabled((data.preferences as any).twoFactorEnabled);
                    }
                }
            }
        };
        loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // [] — run only once on mount to avoid overwriting user's theme selection

    useEffect(() => {
        if (!theme) return;

        const normalizedTheme = normalizeThemePreference(theme);
        setPreferences((current) => (
            current.theme === normalizedTheme
                ? current
                : { ...current, theme: normalizedTheme }
        ));
    }, [theme]);

    const handleThemeChange = (nextTheme: ThemePreference) => {
        setPreferences({ ...preferences, theme: nextTheme });
        setTheme(nextTheme);
    };

    const handleSave = async () => {
        setLoading(true);
        try {
            const session = await getSession();
            if (!session?.uid) return;

            const res = await updateStudentProfile(session.uid, {
                name: userData.name,
                email: userData.email,
                course: userData.course,
                phone: userData.phone,
                profilePhoto: userData.profilePhoto,
                notifications,
                preferences: { ...preferences, twoFactorEnabled } // Include 2FA preference
            });

            if (res.success) {
                setSuccess("Configurações salvas com sucesso!");
                setTimeout(() => setSuccess(""), 3000);
            } else {
                alert("Erro ao salvar: " + res.message);
            }
        } catch (error) {
            console.error(error);
            alert("Erro ao salvar configurações.");
        } finally {
            setLoading(false);
        }
    };

    const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            // Validate size (max 2MB) and type
            if (file.size > 2 * 1024 * 1024) {
                alert("A imagem deve ter no máximo 2MB.");
                return;
            }
            if (!file.type.startsWith("image/")) {
                alert("Formato de arquivo inválido.");
                return;
            }

            const reader = new FileReader();
            reader.onloadend = () => {
                setUserData({ ...userData, profilePhoto: reader.result as string });
            };
            reader.readAsDataURL(file);
        }
    };

    const tabs = [
        { id: "profile", label: "Perfil", icon: User },
        { id: "notifications", label: "Notificações", icon: Bell },
        { id: "security", label: "Segurança", icon: Lock },
        { id: "preferences", label: "Preferências", icon: Globe },
    ];

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Configurações da Conta</h1>

            <div className="flex flex-col md:flex-row gap-6">
                {/* Sidebar Navigation */}
                <div className="w-full md:w-64 space-y-1">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`w-full flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors ${
                                activeTab === tab.id
                                    ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                                    : "text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800/70"
                            }`}
                        >
                            <tab.icon className={`w-5 h-5 mr-3 ${activeTab === tab.id ? "text-blue-500 dark:text-blue-300" : "text-gray-400 dark:text-gray-500"}`} />
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Content Area */}
                <div className="flex-1">
                    <Card className="p-6 min-h-[500px]">
                        {activeTab === "profile" && userData && (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 border-b border-gray-100 dark:border-gray-800 pb-4 mb-4">Dados Pessoais</h2>
                                
                                <div className="flex items-center gap-4 mb-6">
                                    <div className="w-20 h-20 bg-gray-200 rounded-full flex items-center justify-center text-gray-400 dark:bg-gray-800 dark:text-gray-500 overflow-hidden relative group">
                                        {userData.profilePhoto ? (
                                            <img src={userData.profilePhoto} alt="Profile" className="w-full h-full object-cover" />
                                        ) : (
                                            <User className="w-10 h-10" />
                                        )}
                                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                                            <label htmlFor="photo-upload" className="cursor-pointer">
                                                <Upload className="w-6 h-6 text-white" />
                                            </label>
                                            <input id="photo-upload" type="file" className="hidden" accept="image/*" onChange={handlePhotoUpload} />
                                        </div>
                                    </div>
                                    <div>
                                        <p className="font-bold text-gray-900 dark:text-gray-100">Foto de Perfil</p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400">JPG ou PNG. Max 2MB.</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nome Completo</label>
                                        <Input value={userData.name} onChange={(e) => setUserData({...userData, name: e.target.value})} />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email</label>
                                        <Input
                                            value={userData.email ?? ""}
                                            onChange={(e) => setUserData({ ...userData, email: e.target.value })}
                                            placeholder="email@exemplo.com"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Curso</label>
                                        <Input 
                                            value={userData.course} 
                                            onChange={(e) => setUserData({...userData, course: e.target.value})}
                                            placeholder="Digite o nome do curso"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Telefone</label>
                                        <Input value={userData.phone || ""} onChange={(e) => setUserData({...userData, phone: e.target.value})} placeholder="(00) 00000-0000" />
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === "notifications" && (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 border-b border-gray-100 dark:border-gray-800 pb-4 mb-4">Preferências de Notificação</h2>
                                
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-3 hover:bg-gray-50 dark:hover:bg-gray-800/70 rounded-lg">
                                        <span className="text-gray-700 dark:text-gray-200 font-medium">Notificações por Email</span>
                                        <label className="relative inline-flex items-center cursor-pointer">
                                            <input type="checkbox" checked={notifications.email} onChange={(e) => setNotifications({...notifications, email: e.target.checked})} className="sr-only peer" />
                                            <div className="w-11 h-6 bg-gray-200 dark:bg-gray-700 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white dark:after:bg-gray-200 after:border-gray-300 dark:after:border-gray-500 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                        </label>
                                    </div>
                                    <div className="flex items-center justify-between p-3 hover:bg-gray-50 dark:hover:bg-gray-800/70 rounded-lg">
                                        <span className="text-gray-700 dark:text-gray-200 font-medium">Notificações por WhatsApp</span>
                                        <label className="relative inline-flex items-center cursor-pointer">
                                            <input type="checkbox" checked={notifications.whatsapp} onChange={(e) => setNotifications({...notifications, whatsapp: e.target.checked})} className="sr-only peer" />
                                            <div className="w-11 h-6 bg-gray-200 dark:bg-gray-700 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white dark:after:bg-gray-200 after:border-gray-300 dark:after:border-gray-500 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                        </label>
                                    </div>
                                    {notifications.whatsapp && (
                                        <div className="ml-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-700 dark:bg-yellow-900/20 dark:border-yellow-800 dark:text-yellow-300">
                                            Ao ativar o WhatsApp, você concorda em receber mensagens automáticas sobre suas aulas e notas.
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        )}

                        {activeTab === "security" && (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 border-b border-gray-100 dark:border-gray-800 pb-4 mb-4">Segurança e Senha</h2>
                                
                                <div className="space-y-4 max-w-md">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Senha Atual</label>
                                        <Input type="password" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nova Senha</label>
                                        <Input type="password" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Confirmar Nova Senha</label>
                                        <Input type="password" />
                                    </div>
                                </div>

                                <div className="mt-8 pt-6 border-t border-gray-100 dark:border-gray-800">
                                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 mb-1">Autenticação de Dois Fatores (2FA)</h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                                        Quando ativo, um código de verificação será enviado para seu e-mail a cada novo login.
                                    </p>
                                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200 dark:bg-gray-800/70 dark:border-gray-700">
                                        <div className="flex items-center gap-3">
                                            {twoFactorEnabled
                                                ? <ShieldCheck className="w-5 h-5 text-green-500 dark:text-green-400 shrink-0" />
                                                : <ShieldOff className="w-5 h-5 text-gray-400 dark:text-gray-500 shrink-0" />
                                            }
                                            <div>
                                                <p className="font-medium text-gray-900 dark:text-gray-100">
                                                    {twoFactorEnabled ? "2FA ativo" : "Proteger minha conta"}
                                                </p>
                                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                                    {twoFactorEnabled
                                                        ? "Código por e-mail será solicitado no próximo login."
                                                        : "Adiciona uma camada extra de segurança via e-mail."}
                                                </p>
                                            </div>
                                        </div>
                                        <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-4">
                                            <input
                                                type="checkbox"
                                                checked={twoFactorEnabled}
                                                onChange={(e) => setTwoFactorEnabled(e.target.checked)}
                                                className="sr-only peer"
                                            />
                                            <div className="w-11 h-6 bg-gray-200 dark:bg-gray-700 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 dark:peer-focus:ring-blue-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white dark:after:bg-gray-200 after:border-gray-300 dark:after:border-gray-500 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
                                        </label>
                                    </div>
                                    {twoFactorEnabled && (
                                        <div className="mt-3 p-3 bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800 rounded-lg text-sm text-green-700 dark:text-green-300 flex items-start gap-2">
                                            <CheckCircle className="w-4 h-4 mt-0.5 shrink-0" />
                                            <span>2FA via e-mail ativado. Clique em <strong>Salvar Alterações</strong> para confirmar.</span>
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        )}

                        {activeTab === "preferences" && (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 border-b border-gray-100 dark:border-gray-800 pb-4 mb-4">Preferências do Sistema</h2>
                                
                                <div className="space-y-6">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Tema</label>
                                        <div className="grid grid-cols-3 gap-4">
                                            {([
                                                { id: "light", label: "Claro", icon: Sun },
                                                { id: "dark", label: "Escuro", icon: Moon },
                                                { id: "system", label: "Sistema", icon: Globe },
                                            ] as const).map((opt) => (
                                                <button
                                                    key={opt.id}
                                                    type="button"
                                                    onClick={() => handleThemeChange(opt.id)}
                                                    className={`flex flex-col items-center justify-center p-4 rounded-xl transition-all ${
                                                        preferences.theme === opt.id
                                                            ? "border-2 border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                                                            : "border border-gray-200 hover:bg-gray-50 text-gray-600 dark:border-gray-700 dark:hover:bg-gray-800 dark:text-gray-300"
                                                    }`}
                                                >
                                                    <opt.icon className="w-6 h-6 mb-2" />
                                                    <span className="text-xs font-bold">{opt.label}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Idioma</label>
                                        <select
                                            className="w-full bg-white border border-gray-200 rounded-lg p-2.5 text-gray-900 dark:bg-gray-900 dark:border-gray-700 dark:text-gray-100"
                                            value={preferences.language}
                                            onChange={(e) => setPreferences({ ...preferences, language: e.target.value })}
                                        >
                                            <option value="pt-BR">Português (Brasil)</option>
                                            <option value="en-US">English (US)</option>
                                            <option value="es">Español</option>
                                        </select>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {/* Save Button */}
                        <div className="mt-8 pt-6 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
                            {success ? (
                                <span className="text-green-600 dark:text-green-400 text-sm font-bold flex items-center animate-in fade-in slide-in-from-left-2">
                                    <CheckCircle className="w-4 h-4 mr-2" /> {success}
                                </span>
                            ) : (
                                <span></span>
                            )}
                            <Button onClick={handleSave} isLoading={loading} className="px-8">
                                <Save className="w-4 h-4 mr-2" /> Salvar Alterações
                            </Button>
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
}
