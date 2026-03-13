"use client";

import { useState, useEffect, useRef } from "react";
import { Search, Filter, Mail, User, BookOpen, MoreVertical, Loader2, Key, Trash2, Edit, Phone, MessageCircle, Award, Plus, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { getClasses, getAllTeacherStudents, ClassData, removeStudentFromClass, resetStudentPassword, updateStudentMatricula, getStudentContactInfo, getStudentProfile, updateStudentProfile } from "@/actions/teacher";
import { getSession } from "@/actions/auth";

interface Badge {
    id: string;
    name: string;
    description: string;
    icon: string;
    color?: string;
}

interface StudentRow {
    matricula: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    uid?: string | null;
    classes: { id: string; name: string }[];
    lastAccess?: string | null; // ISO String
}

export default function StudentsPage() {
    const [loading, setLoading] = useState(true);
    const [allStudents, setAllStudents] = useState<StudentRow[]>([]);
    const [filteredStudents, setFilteredStudents] = useState<StudentRow[]>([]);
    const [classes, setClasses] = useState<ClassData[]>([]);
    
    // Filters
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedClass, setSelectedClass] = useState<string>("all");
    const [activeTab, setActiveTab] = useState<"list" | "badges">("list");

    // Actions State
    const [activeMenu, setActiveMenu] = useState<string | null>(null);
    const [modalAction, setModalAction] = useState<"remove" | "password" | "matricula" | "whatsapp" | "phone" | "edit_profile" | "assign_badge" | null>(null);
    const [selectedStudent, setSelectedStudent] = useState<StudentRow | null>(null);
    
    // Badges State
    const [badges, setBadges] = useState<Badge[]>([]);
    const [isBadgeModalOpen, setIsBadgeModalOpen] = useState(false);
    const [newBadge, setNewBadge] = useState({ name: "", description: "", icon: "Award", criteria: "", color: "#3b82f6" });
    const [selectedBadgeToAssign, setSelectedBadgeToAssign] = useState<string>("");

    // Modal Form States
    const [newMatricula, setNewMatricula] = useState("");
    const [whatsappMessage, setWhatsappMessage] = useState("");
    const [fetchedPhone, setFetchedPhone] = useState<string | null>(null);
    const [isPhoneVisible, setIsPhoneVisible] = useState(false);
    const [profileData, setProfileData] = useState({ name: "", email: "", phone: "", matricula: "", privateNotes: "" });
    const [isNotesVisible, setIsNotesVisible] = useState(false);
    const [teacherId, setTeacherId] = useState<string | null>(null);

    useEffect(() => {
        getSession().then(session => {
            if (session && (session.role === 'teacher' || session.role === 'TEACHER')) {
                setTeacherId(session.uid);
            }
        });
    }, []);

    useEffect(() => {
        const fetchData = async () => {
            if (!teacherId) return;
            setLoading(true);
            try {
                const classesData = await getClasses(teacherId);
                setClasses(classesData);

                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const studentsData: any[] = await getAllTeacherStudents(teacherId);
                
                setAllStudents(studentsData);
                setFilteredStudents(studentsData);
                
                // Fetch Badges
                const badgesRes = await fetch("/api/v1/badges");
                const badgesJson = await badgesRes.json();
                setBadges(badgesJson.data || []);
                
            } catch (error) {
                console.error("Error fetching data:", error);
            } finally {
                setLoading(false);
            }
        };
        
        fetchData();
    }, [teacherId]);

    // ... existing filter logic ...
    useEffect(() => {
        let result = allStudents;

        if (selectedClass !== "all") {
            result = result.filter(s => s.classes.some(c => c.id === selectedClass));
        }

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            result = result.filter(s => 
                s.name.toLowerCase().includes(lower) || 
                s.matricula.includes(lower) ||
                (s.email && s.email.toLowerCase().includes(lower)) ||
                (s.phone && s.phone.toLowerCase().includes(lower))
            );
        }

        setFilteredStudents(result);
    }, [allStudents, searchTerm, selectedClass]);

    // ... existing helpers ...
    // Close menu when clicking outside
    useEffect(() => {
        const handleClickOutside = () => setActiveMenu(null);
        window.addEventListener("click", handleClickOutside);
        return () => window.removeEventListener("click", handleClickOutside);
    }, []);

    const handleActionClick = async (action: any, student: StudentRow) => {
        setSelectedStudent(student);
        setModalAction(action);
        setActiveMenu(null);
        
        // ... existing action logic ...
        if (action === "matricula") setNewMatricula(student.matricula);
        if (action === "whatsapp") setWhatsappMessage(`Olá ${student.name}, aqui é o Prof. Leonardo...`);
        if (action === "phone" || action === "whatsapp") {
            setFetchedPhone(null);
            setIsPhoneVisible(false);
            const info = await getStudentContactInfo(student.matricula);
            setFetchedPhone(info.phone || "");
        }
        if (action === "edit_profile") {
            const profile = await getStudentProfile(student.matricula);
            if (profile) {
                setProfileData({
                    name: profile.name || "",
                    email: profile.email || "",
                    phone: profile.phone || "",
                    matricula: profile.matricula || "",
                    privateNotes: profile.privateNotes || ""
                });
                setIsNotesVisible(false);
            }
        }
    };
    
    // Badge Handlers
    const handleCreateBadge = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await fetch("/api/v1/badges", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(newBadge)
            });
            
            if (res.ok) {
                const json = await res.json();
                setBadges(prev => [{ ...newBadge, id: json.id } as Badge, ...prev]);
                setIsBadgeModalOpen(false);
                setNewBadge({ name: "", description: "", icon: "Award", criteria: "", color: "#3b82f6" });
                alert("Badge criada com sucesso!");
            } else {
                alert("Erro ao criar badge");
            }
        } catch (error) {
            alert("Erro de conexão");
        }
    };

    const handleAssignBadge = async () => {
        if (!selectedStudent || !selectedBadgeToAssign) return;
        
        try {
            const res = await fetch(`/api/v1/students/${selectedStudent.uid || selectedStudent.matricula}/badges`, { // Assuming uid usually matches id in API
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ badgeId: selectedBadgeToAssign })
            });

            if (res.ok) {
                alert(`Badge concedida a ${selectedStudent.name}!`);
                setModalAction(null);
            } else {
                const err = await res.json();
                alert(err.message || "Erro ao conceder badge");
            }
        } catch (error) {
            alert("Erro de conexão");
        }
    };


    const handleUpdateProfile = async () => {
        if (!selectedStudent) return;
        
        const res = await updateStudentProfile(selectedStudent.matricula, profileData);
        if (res.success) {
            alert("Perfil atualizado com sucesso!");
            // Update local state so the table reflects the latest profile data immediately.
            setAllStudents(prev => prev.map(s => 
                s.matricula === selectedStudent.matricula ? { 
                    ...s, 
                    name: profileData.name,
                    email: profileData.email,
                    phone: profileData.phone,
                    matricula: profileData.matricula
                } : s
            ));
            setSelectedStudent(prev => prev ? {
                ...prev,
                name: profileData.name,
                email: profileData.email,
                phone: profileData.phone,
                matricula: profileData.matricula
            } : prev);
            setModalAction(null);
        } else {
            alert("Erro: " + res.message);
        }
    };

    const handleRemoveStudent = async () => {
        if (!selectedStudent) return;
        if (!confirm(`Confirma a remoção do aluno ${selectedStudent.name} de TODAS as suas turmas? Esta ação não pode ser desfeita.`)) return;

        // Remove from all classes
        for (const cls of selectedStudent.classes) {
            await removeStudentFromClass(cls.id, selectedStudent.matricula);
        }

        // Update local state
        setAllStudents(prev => prev.filter(s => s.matricula !== selectedStudent.matricula));
        setModalAction(null);
        alert("Aluno removido com sucesso.");
    };

    const handlePasswordReset = async () => {
        if (!selectedStudent?.email) {
            alert("Este aluno não possui email cadastrado.");
            return;
        }
        
        const res = await resetStudentPassword(selectedStudent.email);
        if (res.success) {
            alert(res.message);
            setModalAction(null);
        } else {
            alert("Erro: " + res.message);
        }
    };

    const handleUpdateMatricula = async () => {
        if (!selectedStudent || !newMatricula || !teacherId) return;
        
        const res = await updateStudentMatricula(selectedStudent.matricula, newMatricula, teacherId);
        if (res.success) {
            alert("Matrícula atualizada com sucesso!");
            // Update local state
            setAllStudents(prev => prev.map(s => 
                s.matricula === selectedStudent.matricula ? { ...s, matricula: newMatricula } : s
            ));
            setModalAction(null);
        } else {
            alert("Erro: " + res.message);
        }
    };

    const handleSendWhatsapp = () => {
        if (!selectedStudent) return;
        
        let phone = fetchedPhone;
        if (!phone) {
             phone = prompt("Número de telefone não encontrado. Digite o número (com DDD):");
        }

        if (phone) {
             const cleanPhone = phone.replace(/\D/g, "");
             const url = `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(whatsappMessage)}`;
             window.open(url, "_blank");
        }
        
        setModalAction(null);
    };

    return (
        <div className="p-8 max-w-7xl mx-auto min-h-screen bg-gray-50 dark:bg-gray-950">
            <header className="mb-8">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Meus Estudantes</h1>
                <p className="text-gray-500 dark:text-gray-400">Gerencie todos os estudantes de suas turmas</p>
                <div className="flex gap-4 mt-4">
                    <Button variant={activeTab === "list" ? "primary" : "ghost"} onClick={() => setActiveTab("list")}>
                        <User className="w-4 h-4 mr-2" />
                        Lista de Alunos
                    </Button>
                    <Button variant={activeTab === "badges" ? "primary" : "ghost"} onClick={() => setActiveTab("badges")}>
                        <Award className="w-4 h-4 mr-2" />
                        Gerenciar Badges
                    </Button>
                </div>
            </header>

            {activeTab === "list" ? (
                <>
                <Card className="p-6 mb-6">
                <div className="flex flex-col md:flex-row gap-4 justify-between items-center">
                    <div className="relative w-full md:w-96">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                        <Input 
                            placeholder="Buscar por nome, matrícula ou email..." 
                            className="pl-10"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    
                    <div className="flex gap-4 w-full md:w-auto">
                        <div className="relative w-full md:w-64">
                            <select
                                className="w-full h-10 pl-3 pr-8 rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                value={selectedClass}
                                onChange={(e) => setSelectedClass(e.target.value)}
                            >
                                <option value="all">Todas as Turmas</option>
                                {classes.map(c => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>
            </Card>

            {loading ? (
                <div className="flex justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                </div>
            ) : (
                <Card className="overflow-hidden min-h-[400px]">
                    <div className="overflow-visible">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-50 dark:bg-gray-800 text-gray-500 dark:text-gray-400 border-b dark:border-gray-700">
                                <tr>
                                    <th className="px-6 py-4 font-medium">Estudante</th>
                                    <th className="px-6 py-4 font-medium">Matrícula</th>
                                    <th className="px-6 py-4 font-medium">Turmas</th>
                                    <th className="px-6 py-4 font-medium">Último Acesso</th>
                                    <th className="px-6 py-4 font-medium">Contato</th>
                                    <th className="px-6 py-4 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y dark:divide-gray-800">
                                {filteredStudents.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-6 py-12 text-center text-gray-400 dark:text-gray-500">
                                            Nenhum estudante encontrado.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredStudents.map((student) => (
                                        <tr key={student.matricula} className="hover:bg-gray-50 dark:hover:bg-gray-800/60 group">
                                            <td className="px-6 py-4">
                                                <div className="flex items-center">
                                                    <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-700 dark:text-blue-300 font-bold mr-3">
                                                        {student.name.charAt(0).toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <p className="font-medium text-gray-900 dark:text-gray-100">{student.name}</p>
                                                        <p className="text-xs text-gray-500 dark:text-gray-400 md:hidden">{student.matricula}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 font-mono text-gray-600 dark:text-gray-400">
                                                {student.matricula}
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex flex-wrap gap-1">
                                                    {student.classes.map(c => (
                                                        <span key={c.id} className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                                                            <BookOpen className="w-3 h-3 mr-1 text-gray-400 dark:text-gray-500" />
                                                            {c.name}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                {student.lastAccess ? (
                                                    <div className="text-xs">
                                                        <p className="text-gray-900 dark:text-gray-100">
                                                            {new Date(student.lastAccess).toLocaleDateString('pt-BR')}
                                                        </p>
                                                        <p className="text-gray-500 dark:text-gray-400">
                                                            {new Date(student.lastAccess).toLocaleTimeString('pt-BR', {hour: '2-digit', minute:'2-digit'})}
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <span className="text-gray-400 text-xs italic">Nunca acessou</span>
                                                )}
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="space-y-1 text-xs">
                                                    {student.email ? (
                                                        <a href={`mailto:${student.email}`} className="text-blue-600 dark:text-blue-400 hover:underline flex items-center">
                                                            <Mail className="w-3 h-3 mr-1" />
                                                            {student.email}
                                                        </a>
                                                    ) : (
                                                        <span className="text-gray-400 italic block">Email não informado</span>
                                                    )}

                                                    {student.phone ? (
                                                        <a href={`tel:${student.phone}`} className="text-gray-600 dark:text-gray-400 hover:underline flex items-center">
                                                            <Phone className="w-3 h-3 mr-1" />
                                                            {student.phone}
                                                        </a>
                                                    ) : (
                                                        <span className="text-gray-400 italic block">Telefone não informado</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-right relative">
                                                <button 
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setActiveMenu(activeMenu === student.matricula ? null : student.matricula);
                                                    }}
                                                    className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100"
                                                >
                                                    <MoreVertical className="w-4 h-4" />
                                                </button>
                                                
                                                {activeMenu === student.matricula && (
                                                    <div className="absolute right-8 top-0 mt-2 w-48 bg-white rounded-md shadow-lg z-50 border border-gray-100 py-1 text-left">
                                                        <button onClick={() => handleActionClick("password", student)} className="w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center">
                                                            <Key className="w-4 h-4 mr-2" /> Alterar Senha
                                                        </button>
                                                        <button onClick={() => handleActionClick("edit_profile", student)} className="w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center">
                                                            <Edit className="w-4 h-4 mr-2" /> Editar Perfil
                                                        </button>
                                                        <button onClick={() => handleActionClick("matricula", student)} className="w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center">
                                                            <Edit className="w-4 h-4 mr-2" /> Editar Matrícula (Rápido)
                                                        </button>
                                                        <button onClick={() => handleActionClick("phone", student)} className="w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center">
                                                            <Phone className="w-4 h-4 mr-2" /> Ver Telefone
                                                        </button>
                                                        <button onClick={() => handleActionClick("whatsapp", student)} className="w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center">
                                                            <MessageCircle className="w-4 h-4 mr-2" /> Enviar WhatsApp
                                                        </button>
                                                        <div className="border-t border-gray-100 my-1"></div>
                                                        <button onClick={() => handleActionClick("assign_badge", student)} className="w-full px-4 py-2 text-sm text-blue-600 hover:bg-blue-50 flex items-center">
                                                            <Award className="w-4 h-4 mr-2" /> Conceder Badge
                                                        </button>
                                                        <div className="border-t border-gray-100 my-1"></div>
                                                        <button onClick={() => handleActionClick("remove", student)} className="w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center">
                                                            <Trash2 className="w-4 h-4 mr-2" /> Remover Aluno
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="px-6 py-4 border-t bg-gray-50 text-xs text-gray-500 flex justify-between">
                        <span>Total: {filteredStudents.length} estudantes</span>
                    </div>
                </Card>
            )}
            </>
            ) : (
                // BADGES TAB
                <div className="space-y-6">
                    <Card className="p-6">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-xl font-bold">Badges Disponíveis</h2>
                            <Button onClick={() => setIsBadgeModalOpen(true)}>
                                <Plus className="w-4 h-4 mr-2" />
                                Nova Badge
                            </Button>
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {badges.map((badge) => (
                                <div key={badge.id} className="border rounded-xl p-6 flex flex-col items-center text-center bg-white shadow-sm">
                                    <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4 text-white text-2xl shadow-lg" style={{ backgroundColor: badge.color || '#3b82f6' }}>
                                        {badge.icon === 'Award' ? <Award className="w-8 h-8" /> : 
                                         badge.icon === 'Star' ? <Check className="w-8 h-8" /> : <Award className="w-8 h-8" />}
                                    </div>
                                    <h3 className="font-bold text-gray-900 text-lg mb-2">{badge.name}</h3>
                                    <p className="text-sm text-gray-500 mb-4">{badge.description}</p>
                                    <div className="text-xs text-gray-400 mt-auto w-full pt-4 border-t">
                                        ID: {badge.id}
                                    </div>
                                </div>
                            ))}
                            {badges.length === 0 && (
                                <div className="col-span-full py-12 text-center text-gray-400 border-dashed border-2 rounded-xl">
                                    Nenhuma badge cadastrada. Crie a primeira!
                                </div>
                            )}
                        </div>
                    </Card>
                </div>
            )}

            {/* Modal: Create Badge */}
            {isBadgeModalOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <Card className="p-6 w-96 max-w-full">
                        <h3 className="text-lg font-bold mb-4">Criar Nova Badge</h3>
                        <form onSubmit={handleCreateBadge} className="space-y-4">
                            <Input 
                                label="Nome da Badge"
                                required 
                                value={newBadge.name}
                                onChange={e => setNewBadge({...newBadge, name: e.target.value})}
                            />
                            <Input 
                                label="Descrição Curta"
                                required 
                                value={newBadge.description}
                                onChange={e => setNewBadge({...newBadge, description: e.target.value})}
                            />
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Cor</label>
                                <input 
                                    type="color" 
                                    className="w-full h-10 rounded cursor-pointer"
                                    value={newBadge.color}
                                    onChange={e => setNewBadge({...newBadge, color: e.target.value})}
                                />
                            </div>
                            <Input 
                                label="Critérios (Interno)"
                                required 
                                value={newBadge.criteria}
                                onChange={e => setNewBadge({...newBadge, criteria: e.target.value})}
                            />
                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="outline" onClick={() => setIsBadgeModalOpen(false)}>Cancelar</Button>
                                <Button type="submit">Criar Badge</Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

            {/* Modal: Assign Badge */}
            {modalAction === "assign_badge" && selectedStudent && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <Card className="p-6 w-96 max-w-full">
                        <h3 className="text-lg font-bold mb-2">Conceder Badge</h3>
                        <p className="text-sm text-gray-600 mb-4">Para: <b>{selectedStudent.name}</b></p>
                        
                        <div className="mb-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1">Selecione a Badge</label>
                            <select 
                                className="w-full border rounded-lg p-2"
                                value={selectedBadgeToAssign}
                                onChange={e => setSelectedBadgeToAssign(e.target.value)}
                            >
                                <option value="">Selecione...</option>
                                {badges.map(b => (
                                    <option key={b.id} value={b.id}>{b.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setModalAction(null)}>Cancelar</Button>
                            <Button onClick={handleAssignBadge} disabled={!selectedBadgeToAssign}>Conceder</Button>
                        </div>
                    </Card>
                </div>
            )}

            {/* Simple Modal for Remove (Placeholder for others) */}
            {modalAction === "remove" && selectedStudent && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <Card className="p-6 w-96 max-w-full">
                        <h3 className="text-lg font-bold mb-2">Remover Estudante</h3>
                        <p className="text-sm text-gray-600 mb-4">
                            Tem certeza que deseja remover <b>{selectedStudent.name}</b> de todas as turmas?
                        </p>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setModalAction(null)}>Cancelar</Button>
                            <Button variant="danger" onClick={handleRemoveStudent}>Confirmar Remoção</Button>
                        </div>
                    </Card>
                </div>
            )}
            {/* Edit Profile Modal */}
            {modalAction === "edit_profile" && selectedStudent && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <Card className="p-6 w-[500px] max-w-full">
                        <h3 className="text-lg font-bold mb-4">Editar Perfil do Estudante</h3>
                        <div className="space-y-3 mb-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Nome Completo</label>
                                <Input 
                                    value={profileData.name} 
                                    onChange={(e) => setProfileData({...profileData, name: e.target.value})} 
                                    placeholder="Nome do Estudante"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Matrícula</label>
                                    <Input 
                                        value={profileData.matricula} 
                                        onChange={(e) => setProfileData({...profileData, matricula: e.target.value})} 
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Telefone</label>
                                    <Input 
                                        value={profileData.phone} 
                                        onChange={(e) => setProfileData({...profileData, phone: e.target.value})} 
                                        placeholder="(00) 00000-0000"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                                <Input 
                                    value={profileData.email} 
                                    onChange={(e) => setProfileData({...profileData, email: e.target.value})} 
                                    type="email"
                                />
                            </div>
                            
                            <div className="pt-2 border-t border-gray-100 mt-2">
                                <div className="flex justify-between items-center mb-1">
                                    <label className="block text-sm font-medium text-gray-700">
                                        Observações Privadas <span className="text-xs text-gray-400 font-normal">(Visível apenas para professores)</span>
                                    </label>
                                    <button 
                                        type="button"
                                        onClick={() => setIsNotesVisible(!isNotesVisible)}
                                        className="text-xs text-blue-600 hover:underline flex items-center"
                                    >
                                        {isNotesVisible ? "Ocultar" : "Mostrar"}
                                    </button>
                                </div>
                                <div className="relative mt-1">
                                    {isNotesVisible ? (
                                        <textarea 
                                            className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
                                            rows={3}
                                            value={profileData.privateNotes}
                                            onChange={(e) => setProfileData({...profileData, privateNotes: e.target.value})}
                                            placeholder="Anote detalhes importantes sobre o aluno..."
                                            autoFocus
                                        />
                                    ) : (
                                        <div 
                                            className="w-full h-24 p-2 border border-gray-200 rounded-md bg-gray-50 flex items-center justify-center cursor-pointer hover:bg-gray-100 transition-colors"
                                            onClick={() => setIsNotesVisible(true)}
                                        >
                                            <div className="text-center">
                                                <div className="mx-auto w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center mb-1 text-gray-500">
                                                    <Key className="w-4 h-4" />
                                                </div>
                                                <span className="text-xs text-gray-500 font-medium">
                                                    Conteúdo Oculto (Clique para ver)
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setModalAction(null)}>Cancelar</Button>
                            <Button onClick={handleUpdateProfile}>Salvar Alterações</Button>
                        </div>
                    </Card>
                </div>
            )}

            {/* Password Reset Modal */}
            {modalAction === "password" && selectedStudent && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <Card className="p-6 w-96 max-w-full">
                        <h3 className="text-lg font-bold mb-2">Redefinir Senha</h3>
                        <p className="text-sm text-gray-600 mb-4">
                            Deseja enviar um link de redefinição de senha para <b>{selectedStudent.email}</b>?
                        </p>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setModalAction(null)}>Cancelar</Button>
                            <Button onClick={handlePasswordReset}>Enviar Link</Button>
                        </div>
                    </Card>
                </div>
            )}

            {/* Edit Matricula Modal */}
            {modalAction === "matricula" && selectedStudent && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <Card className="p-6 w-96 max-w-full">
                        <h3 className="text-lg font-bold mb-4">Editar Matrícula</h3>
                        <div className="mb-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1">Nova Matrícula</label>
                            <Input 
                                value={newMatricula} 
                                onChange={(e) => setNewMatricula(e.target.value)} 
                                placeholder="Digite a nova matrícula"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setModalAction(null)}>Cancelar</Button>
                            <Button onClick={handleUpdateMatricula}>Salvar</Button>
                        </div>
                    </Card>
                </div>
            )}
             
            {/* Phone Modal */}
            {modalAction === "phone" && selectedStudent && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <Card className="p-6 w-96 max-w-full">
                        <h3 className="text-lg font-bold mb-4">Telefone do Estudante</h3>
                        <div className="mb-4 text-center">
                            {fetchedPhone ? (
                                <div>
                                    <p className="text-sm text-gray-500 mb-1">Número Cadastrado</p>
                                    <p className="text-2xl font-mono tracking-wider">
                                        {isPhoneVisible 
                                            ? fetchedPhone 
                                            : fetchedPhone.replace(/(\d{2})(\d{5})(\d{4})/, "($1) *****-$3")
                                        }
                                    </p>
                                    <button 
                                        onClick={() => setIsPhoneVisible(!isPhoneVisible)}
                                        className="text-xs text-blue-600 mt-2 hover:underline"
                                    >
                                        {isPhoneVisible ? "Ocultar" : "Mostrar Completo"}
                                    </button>
                                </div>
                            ) : (
                                <p className="text-gray-500 italic">Telefone não cadastrado.</p>
                            )}
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button onClick={() => setModalAction(null)}>Fechar</Button>
                        </div>
                    </Card>
                </div>
            )}
             
            {/* WhatsApp Modal */}
            {modalAction === "whatsapp" && selectedStudent && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <Card className="p-6 w-96 max-w-full">
                        <h3 className="text-lg font-bold mb-2">Enviar WhatsApp</h3>
                        <div className="mb-4">
                            {!fetchedPhone && (
                                <div className="mb-3 p-2 bg-yellow-50 text-yellow-700 text-xs rounded border border-yellow-200">
                                    Telefone não encontrado. Você precisará digitar antes de enviar.
                                </div>
                            )}
                            <label className="block text-sm font-medium text-gray-700 mb-1">Mensagem</label>
                            <textarea 
                                className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                rows={4}
                                value={whatsappMessage}
                                onChange={(e) => setWhatsappMessage(e.target.value)}
                            />
                            <p className="text-xs text-gray-500 mt-1 text-right">{whatsappMessage.length}/4096</p>
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setModalAction(null)}>Cancelar</Button>
                            <Button onClick={handleSendWhatsapp} className="bg-green-600 hover:bg-green-700">
                                <MessageCircle className="w-4 h-4 mr-2" /> Enviar
                            </Button>
                        </div>
                    </Card>
                </div>
            )}
        </div>
    );
}
