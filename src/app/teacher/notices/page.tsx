"use client";

import { useState, useEffect } from "react";
import { Plus, Trash2, Edit, Calendar, Clock, Bell, AlertTriangle, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { motion, AnimatePresence } from "framer-motion";
import { getClasses } from "@/actions/teacher";

interface Notice {
    id: string;
    title: string;
    content: string;
    startDate: string;
    duration: number;
    expirationDate: string;
    target: "all" | "class";
    targetId?: string;
    targetClassIds?: string[];
    createdAt: string;
}

export default function NoticesPage() {
    const [notices, setNotices] = useState<Notice[]>([]);
    const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingNotice, setEditingNotice] = useState<Notice | null>(null);
    
    // Form State
    const [formData, setFormData] = useState({
        title: "",
        content: "",
        startDate: new Date().toISOString().split('T')[0],
        duration: 7,
        target: "all" as "all" | "class",
        targetId: "",
        targetClassIds: [] as string[]
    });

    useEffect(() => {
        fetchNotices();
        fetchClasses();
    }, []);

    const fetchClasses = async () => {
        try {
            const data = await getClasses("teacher-123"); // Ideally get ID from context
            setClasses(data);
        } catch (error) {
            console.error(error);
        }
    }

    const fetchNotices = async () => {
        try {
            const res = await fetch("/api/v1/notices/teacher");
            const json = await res.json();
            setNotices(json.data || []);
        } catch (error) {
            console.error("Failed to fetch notices", error);
        } finally {
            setLoading(false);
        }
    };

    const handleEdit = (notice: Notice) => {
        setEditingNotice(notice);
        setFormData({
            title: notice.title,
            content: notice.content,
            startDate: notice.startDate.split('T')[0],
            duration: notice.duration,
            target: notice.target,
            targetId: notice.targetId || "",
            targetClassIds: notice.targetClassIds || (notice.targetId ? [notice.targetId] : [])
        });
        setShowModal(true);
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Tem certeza que deseja excluir este aviso?")) return;
        
        try {
            await fetch(`/api/v1/notices/${id}`, { method: "DELETE" });
            setNotices(prev => prev.filter(n => n.id !== id));
        } catch (error) {
            alert("Erro ao excluir aviso");
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        try {
            const url = editingNotice ? `/api/v1/notices/${editingNotice.id}` : "/api/v1/notices/teacher";
            const method = editingNotice ? "PUT" : "POST";

            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData)
            });

            if (res.ok) {
                setShowModal(false);
                setEditingNotice(null);
                setFormData({ title: "", content: "", startDate: new Date().toISOString().split('T')[0], duration: 7, target: "all", targetId: "", targetClassIds: [] });
                fetchNotices();
            } else {
                const err = await res.json();
                alert(err.message || "Erro ao salvar aviso");
            }
        } catch (error) {
            alert("Erro ao processar requisição");
        }
    };

    return (
        <div className="p-8 max-w-7xl mx-auto min-h-screen bg-gray-50">
            <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center">
                        <Bell className="w-6 h-6 mr-2 text-blue-600" />
                        Mural de Recados
                    </h1>
                    <p className="text-gray-500">Gerencie os avisos importantes para seus alunos.</p>
                </div>
                <Button onClick={() => {
                    setEditingNotice(null);
                    setFormData({ title: "", content: "", startDate: new Date().toISOString().split('T')[0], duration: 7, target: "all", targetId: "", targetClassIds: [] });
                    setShowModal(true);
                }}>
                    <Plus className="w-4 h-4 mr-2" /> Novo Aviso
                </Button>
            </div>

            {loading ? (
                <div className="flex justify-center py-12">
                    <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
                </div>
            ) : notices.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-200 shadow-sm">
                    <Bell className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                    <p className="text-gray-500">Nenhum aviso cadastrado.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {notices.map((notice) => {
                        const isExpired = new Date(notice.expirationDate) < new Date();
                        const isActive = new Date(notice.startDate) <= new Date() && !isExpired;
                        
                        return (
                            <Card key={notice.id} className={`relative overflow-hidden ${isExpired ? 'opacity-60 bg-gray-50' : 'bg-white'}`}>
                                <div className={`absolute top-0 left-0 w-1 h-full ${isActive ? 'bg-green-500' : isExpired ? 'bg-gray-300' : 'bg-yellow-500'}`}></div>
                                <div className="p-5">
                                    <div className="flex justify-between items-start mb-2">
                                        <h3 className="font-bold text-gray-900 line-clamp-1 pr-8">{notice.title}</h3>
                                        <div className="absolute top-4 right-4 flex gap-1">
                                            <button onClick={() => handleEdit(notice)} className="text-gray-400 hover:text-blue-600 p-1">
                                                <Edit className="w-4 h-4" />
                                            </button>
                                            <button onClick={() => handleDelete(notice.id)} className="text-gray-400 hover:text-red-600 p-1">
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                    
                                    <p className="text-sm text-gray-600 line-clamp-3 mb-4 h-12 whitespace-pre-wrap">{notice.content}</p>
                                    
                                    <div className="flex flex-col gap-1 text-xs text-gray-500 border-t pt-3">
                                        <div className="flex items-center">
                                            <Calendar className="w-3 h-3 mr-2" />
                                            Início: {new Date(notice.startDate).toLocaleDateString()}
                                        </div>
                                        <div className="flex items-center">
                                            <Clock className="w-3 h-3 mr-2" />
                                            Expira: {new Date(notice.expirationDate).toLocaleDateString()}
                                        </div>
                                        <div className="mt-1 font-medium flex items-center gap-1">
                                            {isActive ? (
                                                <span className="text-green-600 bg-green-50 px-2 py-0.5 rounded-full">Ativo</span>
                                            ) : isExpired ? (
                                                <span className="text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">Expirado</span>
                                            ) : (
                                                <span className="text-yellow-600 bg-yellow-50 px-2 py-0.5 rounded-full">Agendado</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Modal */}
            <AnimatePresence>
                {showModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto"
                        >
                            <h2 className="text-xl font-bold mb-4">{editingNotice ? "Editar Aviso" : "Novo Aviso"}</h2>
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Título</label>
                                    <Input required value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} placeholder="Ex: Prova Remarcada" />
                                </div>
                                
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Conteúdo</label>
                                    <textarea 
                                        className="w-full border rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" 
                                        rows={4}
                                        required
                                        value={formData.content}
                                        onChange={e => setFormData({...formData, content: e.target.value})}
                                        placeholder="Detalhes do aviso..."
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Destino *</label>
                                    <div className="grid grid-cols-2 gap-2 mb-2">
                                        <button 
                                            type="button" 
                                            onClick={() => setFormData({...formData, target: "all"})}
                                            className={`p-2 text-sm rounded-lg border text-center ${formData.target === 'all' ? 'bg-blue-50 border-blue-500 text-blue-700' : 'bg-white border-gray-200 text-gray-700'}`}
                                        >
                                            <Bell className="w-4 h-4 mx-auto mb-1" />
                                            Todos os Alunos
                                        </button>
                                        <button 
                                            type="button" 
                                            onClick={() => setFormData({...formData, target: "class"})}
                                            className={`p-2 text-sm rounded-lg border text-center ${formData.target === 'class' ? 'bg-blue-50 border-blue-500 text-blue-700' : 'bg-white border-gray-200 text-gray-700'}`}
                                        >
                                            <Users className="w-4 h-4 mx-auto mb-1" />
                                            Turmas Específicas
                                        </button>
                                    </div>
                                    
                                    {formData.target === "class" && (
                                        <div className="space-y-2 max-h-40 overflow-y-auto border p-2 rounded-lg bg-gray-50">
                                            {classes.length === 0 ? (
                                                <p className="text-xs text-gray-500">Nenhuma turma encontrada.</p>
                                            ) : (
                                                classes.map(cls => (
                                                    <label key={cls.id} className="flex items-center space-x-2 cursor-pointer p-1 hover:bg-white rounded">
                                                        <input 
                                                            type="checkbox" 
                                                            checked={formData.targetClassIds.includes(cls.id)}
                                                            onChange={(e) => {
                                                                const newIds = e.target.checked 
                                                                    ? [...formData.targetClassIds, cls.id]
                                                                    : formData.targetClassIds.filter(id => id !== cls.id);
                                                                setFormData({...formData, targetClassIds: newIds});
                                                            }}
                                                            className="rounded text-blue-600 focus:ring-blue-500"
                                                        />
                                                        <span className="text-sm text-gray-700">{cls.name}</span>
                                                    </label>
                                                ))
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Data Início</label>
                                        <Input type="date" required value={formData.startDate} onChange={e => setFormData({...formData, startDate: e.target.value})} />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Duração (Dias)</label>
                                        <Input type="number" min={1} max={365} required value={formData.duration} onChange={e => setFormData({...formData, duration: Number(e.target.value)})} />
                                    </div>
                                </div>

                                <div className="bg-blue-50 p-3 rounded-lg text-xs text-blue-800 flex items-start">
                                    <AlertTriangle className="w-4 h-4 mr-2 flex-shrink-0" />
                                    <p>O aviso ficará visível de {new Date(formData.startDate).toLocaleDateString()} até {(() => {
                                        const d = new Date(formData.startDate);
                                        d.setDate(d.getDate() + formData.duration);
                                        return d.toLocaleDateString();
                                    })()}.</p>
                                </div>

                                <div className="flex justify-end gap-2 pt-4 border-t mt-4">
                                    <Button type="button" variant="outline" onClick={() => setShowModal(false)}>Cancelar</Button>
                                    <Button type="submit">Salvar</Button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
