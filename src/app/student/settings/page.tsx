"use client";

import { useState, useEffect } from "react";
import { User, Bell, Lock, Globe, Moon, Sun, Save, CheckCircle, Upload } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { motion } from "framer-motion";
import { getStudentData, updateStudentProfile } from "@/actions/student";
import { getSession } from "@/actions/auth";

export default function SettingsPage() {
    const [activeTab, setActiveTab] = useState("profile");
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState("");
    const [userData, setUserData] = useState<any>(null);
    const [notifications, setNotifications] = useState({
        email: true,
        whatsapp: false
    });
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
            }
        };
        loadData();
    }, []);

    const handleSave = async () => {
        setLoading(true);
        try {
            const session = await getSession();
            if (!session?.uid) return;

            const res = await updateStudentProfile(session.uid, {
                name: userData.name,
                course: userData.course,
                phone: userData.phone,
                profilePhoto: userData.profilePhoto,
                notifications // Pass notifications object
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
            <h1 className="text-2xl font-bold text-gray-900">Configurações da Conta</h1>

            <div className="flex flex-col md:flex-row gap-6">
                {/* Sidebar Navigation */}
                <div className="w-full md:w-64 space-y-1">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`w-full flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors ${
                                activeTab === tab.id
                                    ? "bg-blue-50 text-blue-700"
                                    : "text-gray-600 hover:bg-gray-50"
                            }`}
                        >
                            <tab.icon className={`w-5 h-5 mr-3 ${activeTab === tab.id ? "text-blue-500" : "text-gray-400"}`} />
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Content Area */}
                <div className="flex-1">
                    <Card className="p-6 min-h-[500px]">
                        {activeTab === "profile" && userData && (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                                <h2 className="text-lg font-bold text-gray-900 border-b pb-4 mb-4">Dados Pessoais</h2>
                                
                                <div className="flex items-center gap-4 mb-6">
                                    <div className="w-20 h-20 bg-gray-200 rounded-full flex items-center justify-center text-gray-400 overflow-hidden relative group">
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
                                        <p className="font-bold text-gray-900">Foto de Perfil</p>
                                        <p className="text-xs text-gray-500">JPG ou PNG. Max 2MB.</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Nome Completo</label>
                                        <Input value={userData.name} onChange={(e) => setUserData({...userData, name: e.target.value})} />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                                        <Input value={userData.email || "email@exemplo.com"} disabled className="bg-gray-50" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Curso</label>
                                        <Input 
                                            value={userData.course} 
                                            onChange={(e) => setUserData({...userData, course: e.target.value})}
                                            placeholder="Digite o nome do curso"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Telefone</label>
                                        <Input value={userData.phone || ""} onChange={(e) => setUserData({...userData, phone: e.target.value})} placeholder="(00) 00000-0000" />
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === "notifications" && (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                                <h2 className="text-lg font-bold text-gray-900 border-b pb-4 mb-4">Preferências de Notificação</h2>
                                
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg">
                                        <span className="text-gray-700 font-medium">Notificações por Email</span>
                                        <label className="relative inline-flex items-center cursor-pointer">
                                            <input type="checkbox" checked={notifications.email} onChange={(e) => setNotifications({...notifications, email: e.target.checked})} className="sr-only peer" />
                                            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                        </label>
                                    </div>
                                    <div className="flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg">
                                        <span className="text-gray-700 font-medium">Notificações por WhatsApp</span>
                                        <label className="relative inline-flex items-center cursor-pointer">
                                            <input type="checkbox" checked={notifications.whatsapp} onChange={(e) => setNotifications({...notifications, whatsapp: e.target.checked})} className="sr-only peer" />
                                            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                        </label>
                                    </div>
                                    {notifications.whatsapp && (
                                        <div className="ml-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-700">
                                            Ao ativar o WhatsApp, você concorda em receber mensagens automáticas sobre suas aulas e notas.
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        )}

                        {activeTab === "security" && (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                                <h2 className="text-lg font-bold text-gray-900 border-b pb-4 mb-4">Segurança e Senha</h2>
                                
                                <div className="space-y-4 max-w-md">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Senha Atual</label>
                                        <Input type="password" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Nova Senha</label>
                                        <Input type="password" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Confirmar Nova Senha</label>
                                        <Input type="password" />
                                    </div>
                                </div>

                                <div className="mt-8 pt-6 border-t border-gray-100">
                                    <h3 className="text-sm font-bold text-gray-900 mb-4">Autenticação de Dois Fatores (2FA)</h3>
                                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200">
                                        <div>
                                            <p className="font-medium text-gray-900">Proteger minha conta</p>
                                            <p className="text-xs text-gray-500">Adiciona uma camada extra de segurança.</p>
                                        </div>
                                        <Button variant="outline" size="sm">Configurar</Button>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === "preferences" && (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                                <h2 className="text-lg font-bold text-gray-900 border-b pb-4 mb-4">Preferências do Sistema</h2>
                                
                                <div className="space-y-6">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-3">Tema</label>
                                        <div className="grid grid-cols-3 gap-4">
                                            <button className="flex flex-col items-center justify-center p-4 border-2 border-blue-500 bg-blue-50 rounded-xl text-blue-700">
                                                <Sun className="w-6 h-6 mb-2" />
                                                <span className="text-xs font-bold">Claro</span>
                                            </button>
                                            <button className="flex flex-col items-center justify-center p-4 border border-gray-200 hover:bg-gray-50 rounded-xl text-gray-600">
                                                <Moon className="w-6 h-6 mb-2" />
                                                <span className="text-xs font-bold">Escuro</span>
                                            </button>
                                            <button className="flex flex-col items-center justify-center p-4 border border-gray-200 hover:bg-gray-50 rounded-xl text-gray-600">
                                                <Globe className="w-6 h-6 mb-2" />
                                                <span className="text-xs font-bold">Sistema</span>
                                            </button>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Idioma</label>
                                        <select className="w-full bg-white border border-gray-200 rounded-lg p-2.5">
                                            <option>Português (Brasil)</option>
                                            <option>English (US)</option>
                                            <option>Español</option>
                                        </select>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {/* Save Button */}
                        <div className="mt-8 pt-6 border-t border-gray-100 flex items-center justify-between">
                            {success ? (
                                <span className="text-green-600 text-sm font-bold flex items-center animate-in fade-in slide-in-from-left-2">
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
