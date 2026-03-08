"use client";

import { useState, useEffect } from "react";
import { Plus, Trash2, Edit, Calendar as CalendarIcon, Clock, Bell, AlertTriangle, Users, User, Search, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { motion, AnimatePresence } from "framer-motion";
import { getClasses, getAllTeacherStudents, ClassData } from "@/actions/teacher";

interface Event {
    id: string;
    title: string;
    description: string;
    date: string;
    targetType: "class" | "student";
    targetId: string;
}

interface StudentOption {
    matricula: string;
    name: string;
}

export default function AgendaPage() {
    const [events, setEvents] = useState<Event[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingEvent, setEditingEvent] = useState<Event | null>(null);
    
    // Data for selectors
    const [classes, setClasses] = useState<ClassData[]>([]);
    const [students, setStudents] = useState<StudentOption[]>([]);
    const [studentSearch, setStudentSearch] = useState("");
    const [filteredStudents, setFilteredStudents] = useState<StudentOption[]>([]);
    const [isStudentSearchOpen, setIsStudentSearchOpen] = useState(false);

    // Form State
    const [formData, setFormData] = useState({
        title: "",
        description: "",
        date: new Date().toISOString().split('T')[0],
        time: "12:00",
        targetType: "class" as "class" | "student",
        targetId: ""
    });

    useEffect(() => {
        fetchEvents();
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const [classesData, studentsData] = await Promise.all([
                getClasses("teacher-123"),
                getAllTeacherStudents("teacher-123")
            ]);
            setClasses(classesData);
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            setStudents((studentsData as any[]).map(s => ({ matricula: s.matricula, name: s.name })));
        } catch (error) {
            console.error("Error fetching data", error);
        }
    };

    const fetchEvents = async () => {
        try {
            const res = await fetch("/api/v1/events");
            const json = await res.json();
            setEvents(json.data || []);
        } catch (error) {
            console.error("Failed to fetch events", error);
        } finally {
            setLoading(false);
        }
    };

    // Filter students for search
    useEffect(() => {
        if (studentSearch) {
            const lower = studentSearch.toLowerCase();
            setFilteredStudents(students.filter(s => 
                s.name.toLowerCase().includes(lower) || 
                s.matricula.includes(lower)
            ).slice(0, 5)); // Limit to 5 results
        } else {
            setFilteredStudents([]);
        }
    }, [studentSearch, students]);

    const handleEdit = (event: Event) => {
        setEditingEvent(event);
        const dateObj = new Date(event.date);
        setFormData({
            title: event.title,
            description: event.description,
            date: dateObj.toISOString().split('T')[0],
            time: dateObj.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
            targetType: event.targetType,
            targetId: event.targetId
        });
        
        // Pre-fill search if student
        if (event.targetType === 'student') {
            const student = students.find(s => s.matricula === event.targetId);
            setStudentSearch(student ? `${student.name} (${student.matricula})` : event.targetId);
        }
        
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        try {
            const dateTime = `${formData.date}T${formData.time}:00`;
            const payload = {
                title: formData.title,
                description: formData.description,
                date: dateTime,
                targetType: formData.targetType,
                targetId: formData.targetId
            };

            const url = editingEvent ? `/api/v1/events/${editingEvent.id}` : "/api/v1/events";
            const method = editingEvent ? "PUT" : "POST"; // Ensure API supports PUT
            
            // If API doesn't support PUT on /events (bulk) or needs ID, handled by URL.
            // Check if API supports PUT. If not, maybe use POST for now or update API.
            // Assuming API update is needed or already supports it.
            // Wait, previous turns implemented GET/POST for /api/v1/events. 
            // I might need to implement PUT in /api/v1/events/[id]/route.ts if not exists.
            
            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                setShowModal(false);
                setEditingEvent(null);
                setFormData({ title: "", description: "", date: new Date().toISOString().split('T')[0], time: "12:00", targetType: "class", targetId: "" });
                setStudentSearch("");
                fetchEvents();
                alert(editingEvent ? "Evento atualizado!" : "Evento agendado com sucesso!");
            } else {
                // Fallback for missing PUT endpoint (simulated)
                if (method === "PUT" && res.status === 405) {
                    alert("Edição não suportada pela API ainda.");
                } else {
                    const err = await res.json();
                    alert(err.message || "Erro ao salvar evento");
                }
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
                        <CalendarIcon className="w-6 h-6 mr-2 text-blue-600" />
                        Agenda Acadêmica
                    </h1>
                    <p className="text-gray-500">Agende compromissos para turmas ou alunos específicos.</p>
                </div>
                <Button onClick={() => {
                    setEditingEvent(null);
                    setFormData({ title: "", description: "", date: new Date().toISOString().split('T')[0], time: "12:00", targetType: "class", targetId: "" });
                    setStudentSearch("");
                    setShowModal(true);
                }}>
                    <Plus className="w-4 h-4 mr-2" /> Novo Compromisso
                </Button>
            </div>

            {loading ? (
                <div className="flex justify-center py-12">
                    <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
                </div>
            ) : events.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-200 shadow-sm">
                    <CalendarIcon className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                    <p className="text-gray-500">Nenhum evento futuro agendado.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {events.map((event) => (
                        <Card key={event.id} className="p-4 flex items-start justify-between hover:shadow-md transition-shadow group">
                            <div className="flex items-start gap-4">
                                <div className="bg-blue-50 p-3 rounded-lg text-center min-w-[60px]">
                                    <span className="block text-xs font-bold text-blue-600 uppercase">
                                        {new Date(event.date).toLocaleDateString('pt-BR', { month: 'short' })}
                                    </span>
                                    <span className="block text-xl font-bold text-blue-900">
                                        {new Date(event.date).getDate()}
                                    </span>
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-900">{event.title}</h3>
                                    <p className="text-sm text-gray-600 mt-1">{event.description}</p>
                                    <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
                                        <span className="flex items-center">
                                            <Clock className="w-3 h-3 mr-1" />
                                            {new Date(event.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                        <span className="flex items-center bg-gray-100 px-2 py-0.5 rounded-full">
                                            {event.targetType === 'class' ? <Users className="w-3 h-3 mr-1" /> : <User className="w-3 h-3 mr-1" />}
                                            {event.targetType === 'class' ? 'Turma' : 'Aluno'}: {event.targetId}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <button 
                                onClick={() => handleEdit(event)}
                                className="opacity-0 group-hover:opacity-100 p-2 text-gray-400 hover:text-blue-600 transition-opacity"
                                title="Editar Evento"
                            >
                                <Edit className="w-4 h-4" />
                            </button>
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
                            <h2 className="text-xl font-bold mb-4">{editingEvent ? "Editar Compromisso" : "Novo Compromisso"}</h2>
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Título</label>
                                    <Input required value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} placeholder="Ex: Entrega de Trabalho" />
                                </div>
                                
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Descrição</label>
                                    <textarea 
                                        className="w-full border rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" 
                                        rows={3}
                                        value={formData.description}
                                        onChange={e => setFormData({...formData, description: e.target.value})}
                                        placeholder="Detalhes..."
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Data</label>
                                        <Input type="date" required value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Hora</label>
                                        <Input type="time" required value={formData.time} onChange={e => setFormData({...formData, time: e.target.value})} />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Destinatário</label>
                                        <select 
                                            className="w-full border rounded-lg p-2.5 bg-white text-sm"
                                            value={formData.targetType}
                                            onChange={e => {
                                                setFormData({...formData, targetType: e.target.value as any, targetId: ""});
                                                setStudentSearch("");
                                            }}
                                        >
                                            <option value="class">Turma Inteira</option>
                                            <option value="student">Aluno Específico</option>
                                        </select>
                                    </div>
                                    <div className="relative">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">
                                            {formData.targetType === 'class' ? "Selecione a Turma" : "Buscar Aluno (Matrícula)"}
                                        </label>
                                        
                                        {formData.targetType === 'class' ? (
                                            <select
                                                className="w-full border rounded-lg p-2.5 bg-white text-sm"
                                                value={formData.targetId}
                                                onChange={e => setFormData({...formData, targetId: e.target.value})}
                                                required
                                            >
                                                <option value="">Selecione...</option>
                                                {classes.map(c => (
                                                    <option key={c.id} value={c.id}>{c.name}</option>
                                                ))}
                                            </select>
                                        ) : (
                                            // Student Search Input
                                            <div className="relative">
                                                <Input 
                                                    value={studentSearch} 
                                                    onChange={e => {
                                                        setStudentSearch(e.target.value);
                                                        setIsStudentSearchOpen(true);
                                                        // Clear ID if typing fresh
                                                        if (formData.targetId && !e.target.value.includes(formData.targetId)) {
                                                            setFormData({...formData, targetId: ""});
                                                        }
                                                    }}
                                                    onFocus={() => setIsStudentSearchOpen(true)}
                                                    placeholder="Digite nome ou matrícula..."
                                                    required={!formData.targetId} // Require only if no ID set (simplified)
                                                    className={formData.targetId ? "border-green-500 ring-green-500" : ""}
                                                />
                                                {formData.targetId && (
                                                    <div className="absolute right-3 top-2.5 text-green-500 pointer-events-none">
                                                        <Check className="w-4 h-4" />
                                                    </div>
                                                )}
                                                
                                                {/* Dropdown Results */}
                                                {isStudentSearchOpen && filteredStudents.length > 0 && (
                                                    <div className="absolute z-10 w-full bg-white border border-gray-200 rounded-md shadow-lg mt-1 max-h-48 overflow-y-auto">
                                                        {filteredStudents.map(s => (
                                                            <div 
                                                                key={s.matricula}
                                                                className="p-2 hover:bg-gray-100 cursor-pointer text-sm"
                                                                onClick={() => {
                                                                    setFormData({...formData, targetId: s.matricula});
                                                                    setStudentSearch(`${s.name} (${s.matricula})`);
                                                                    setIsStudentSearchOpen(false);
                                                                }}
                                                            >
                                                                <div className="font-medium">{s.name}</div>
                                                                <div className="text-xs text-gray-500">{s.matricula}</div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="flex justify-end gap-2 pt-4 border-t mt-4">
                                    <Button type="button" variant="outline" onClick={() => setShowModal(false)}>Cancelar</Button>
                                    <Button type="submit">{editingEvent ? "Salvar Alterações" : "Agendar"}</Button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
