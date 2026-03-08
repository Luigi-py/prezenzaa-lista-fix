"use client";

import { useState, useEffect } from "react";
import { Plus, Edit, Trash2, Search, Filter, BookOpen, Image as ImageIcon, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { motion, AnimatePresence } from "framer-motion";

interface Course {
    id: string;
    name: string;
    description: string;
    duration: number;
    coordinator: string;
    status: "active" | "inactive";
    image?: string;
}

export default function CoursesPage() {
    const [courses, setCourses] = useState<Course[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingCourse, setEditingCourse] = useState<Course | null>(null);
    const [searchTerm, setSearchTerm] = useState("");
    
    // Form State
    const [formData, setFormData] = useState({
        name: "",
        description: "",
        duration: 8,
        coordinator: "",
        status: "active",
        image: ""
    });

    useEffect(() => {
        fetchCourses();
    }, []);

    const fetchCourses = async () => {
        try {
            const res = await fetch("/api/v1/courses");
            const json = await res.json();
            setCourses(json.data || []);
        } catch (error) {
            console.error("Failed to fetch courses", error);
        } finally {
            setLoading(false);
        }
    };

    const handleEdit = (course: Course) => {
        setEditingCourse(course);
        setFormData({
            name: course.name,
            description: course.description,
            duration: course.duration,
            coordinator: course.coordinator,
            status: course.status,
            image: course.image || ""
        });
        setShowModal(true);
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Tem certeza que deseja excluir este curso?")) return;
        
        try {
            await fetch(`/api/v1/courses/${id}`, { method: "DELETE" });
            fetchCourses();
        } catch (error) {
            alert("Erro ao excluir curso");
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        try {
            const url = editingCourse ? `/api/v1/courses/${editingCourse.id}` : "/api/v1/courses";
            const method = editingCourse ? "PATCH" : "POST";

            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData)
            });

            if (res.ok) {
                setShowModal(false);
                setEditingCourse(null);
                setFormData({ name: "", description: "", duration: 8, coordinator: "", status: "active", image: "" });
                fetchCourses();
            } else {
                alert("Erro ao salvar curso");
            }
        } catch (error) {
            alert("Erro ao processar requisição");
        }
    };

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 2 * 1024 * 1024) return alert("Máximo 2MB");
            const reader = new FileReader();
            reader.onloadend = () => {
                setFormData({ ...formData, image: reader.result as string });
            };
            reader.readAsDataURL(file);
        }
    };

    const filteredCourses = courses.filter(c => 
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.coordinator.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-6 p-6">
            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Gerenciamento de Cursos</h1>
                    <p className="text-gray-500">Cadastre e edite os cursos oferecidos.</p>
                </div>
                <Button onClick={() => {
                    setEditingCourse(null);
                    setFormData({ name: "", description: "", duration: 8, coordinator: "", status: "active", image: "" });
                    setShowModal(true);
                }}>
                    <Plus className="w-4 h-4 mr-2" /> Novo Curso
                </Button>
            </div>

            <div className="relative">
                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                    <Search className="w-5 h-5 text-gray-400" />
                </div>
                <Input 
                    placeholder="Buscar curso por nome ou coordenador..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                />
            </div>

            {loading ? (
                <div className="flex justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                </div>
            ) : filteredCourses.length === 0 ? (
                <div className="text-center py-12 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                    <BookOpen className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                    <p className="text-gray-500">Nenhum curso encontrado.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredCourses.map((course) => (
                        <Card key={course.id} className="overflow-hidden group">
                            <div className="h-32 bg-gray-100 relative">
                                {course.image ? (
                                    <img src={course.image} alt={course.name} className="w-full h-full object-cover" />
                                ) : (
                                    <div className="flex items-center justify-center h-full text-gray-400">
                                        <ImageIcon className="w-8 h-8" />
                                    </div>
                                )}
                                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button onClick={() => handleEdit(course)} className="p-1.5 bg-white/90 rounded-lg hover:text-blue-600 shadow-sm">
                                        <Edit className="w-4 h-4" />
                                    </button>
                                    <button onClick={() => handleDelete(course.id)} className="p-1.5 bg-white/90 rounded-lg hover:text-red-600 shadow-sm">
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                            <div className="p-5">
                                <div className="flex justify-between items-start mb-2">
                                    <h3 className="font-bold text-gray-900 line-clamp-1">{course.name}</h3>
                                    <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-full ${
                                        course.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                                    }`}>
                                        {course.status === 'active' ? 'Ativo' : 'Inativo'}
                                    </span>
                                </div>
                                <p className="text-sm text-gray-500 line-clamp-2 mb-4 h-10">{course.description}</p>
                                
                                <div className="flex justify-between items-center text-xs text-gray-500 border-t pt-3">
                                    <span>{course.duration} Semestres</span>
                                    <span className="truncate max-w-[120px]" title={course.coordinator}>Coord: {course.coordinator}</span>
                                </div>
                            </div>
                        </Card>
                    ))}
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
                            <h2 className="text-xl font-bold mb-4">{editingCourse ? "Editar Curso" : "Novo Curso"}</h2>
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Nome do Curso *</label>
                                    <Input required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
                                </div>
                                
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Descrição</label>
                                    <textarea 
                                        className="w-full border rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" 
                                        rows={3}
                                        maxLength={500}
                                        value={formData.description}
                                        onChange={e => setFormData({...formData, description: e.target.value})}
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Duração (Semestres)</label>
                                        <Input type="number" min={1} max={12} value={formData.duration} onChange={e => setFormData({...formData, duration: Number(e.target.value)})} />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                                        <select 
                                            className="w-full border rounded-lg p-2.5 bg-white text-sm"
                                            value={formData.status}
                                            onChange={e => setFormData({...formData, status: e.target.value as any})}
                                        >
                                            <option value="active">Ativo</option>
                                            <option value="inactive">Inativo</option>
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Coordenador *</label>
                                    <Input required value={formData.coordinator} onChange={e => setFormData({...formData, coordinator: e.target.value})} />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Imagem de Capa</label>
                                    <input type="file" accept="image/*" onChange={handleImageUpload} className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
                                    {formData.image && (
                                        <div className="mt-2 h-20 w-full bg-gray-100 rounded overflow-hidden">
                                            <img src={formData.image} alt="Preview" className="w-full h-full object-cover" />
                                        </div>
                                    )}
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
