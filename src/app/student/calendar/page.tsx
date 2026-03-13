"use client";

import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Plus, Calendar as CalendarIcon, Clock, MapPin, Globe } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { motion, AnimatePresence } from "framer-motion";

interface Event {
    id: string;
    title: string;
    start: string;
    end?: string;
    type: "session" | "deadline" | "event";
    classId?: string;
}

export default function CalendarPage() {
    const [currentDate, setCurrentDate] = useState(new Date());
    const [events, setEvents] = useState<Event[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedDate, setSelectedDate] = useState<Date | null>(null);
    const [showAddModal, setShowAddModal] = useState(false);
    const [newEventTitle, setNewEventTitle] = useState("");
    const [googleConnected, setGoogleConnected] = useState(false);
    const [syncing, setSyncing] = useState(false);

    const handleGoogleConnect = () => {
        setSyncing(true);
        // Mock OAuth flow
        setTimeout(() => {
            setGoogleConnected(true);
            setSyncing(false);
            alert("Google Calendar conectado com sucesso! Eventos sincronizados.");
        }, 1500);
    };

    useEffect(() => {
        fetchEvents();
    }, [currentDate]);

    const fetchEvents = async () => {
        try {
            const start = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).toISOString();
            const end = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).toISOString();
            
            const res = await fetch(`/api/v1/student/calendar?start=${start}&end=${end}`);
            if (res.ok) {
                const json = await res.json();
                setEvents(json.data);
            }
        } catch (error) {
            console.error("Failed to fetch calendar events", error);
        } finally {
            setLoading(false);
        }
    };

    const handleAddEvent = async () => {
        if (!newEventTitle || !selectedDate) return;

        try {
            const res = await fetch("/api/v1/student/calendar", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    title: newEventTitle,
                    start: selectedDate.toISOString(),
                    type: "event"
                })
            });

            if (res.ok) {
                setShowAddModal(false);
                setNewEventTitle("");
                fetchEvents(); // Refresh
            }
        } catch (error) {
            alert("Erro ao criar evento");
        }
    };

    // Calendar logic
    const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
    const firstDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay();
    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
    const blanks = Array.from({ length: firstDay }, (_, i) => i);

    const monthName = currentDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });

    const getEventsForDay = (day: number) => {
        const dateStr = new Date(currentDate.getFullYear(), currentDate.getMonth(), day).toISOString().split('T')[0];
        return events.filter(e => e.start.startsWith(dateStr));
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Calendário Acadêmico</h1>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={handleGoogleConnect} isLoading={syncing} className={googleConnected ? "border-green-500 text-green-600 bg-green-50" : "bg-white text-gray-700 border border-gray-300 hover:bg-gray-50"}>
                        <Globe className="w-4 h-4 mr-2" />
                        {googleConnected ? "Sincronizado" : "Conectar Google Calendar"}
                    </Button>
                    <Button variant="outline" onClick={() => setCurrentDate(new Date())}>Hoje</Button>
                    <Button onClick={() => setShowAddModal(true)}>
                        <Plus className="w-4 h-4 mr-2" /> Novo Evento
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Calendar Grid */}
                <div className="lg:col-span-2 bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-xl font-bold capitalize text-gray-800 dark:text-gray-100">{monthName}</h2>
                        <div className="flex gap-2">
                            <button onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg">
                                <ChevronLeft className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                            </button>
                            <button onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg">
                                <ChevronRight className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-7 gap-2 text-center mb-2 text-sm font-medium text-gray-500 dark:text-gray-400">
                        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => <div key={d}>{d}</div>)}
                    </div>
                    
                    <div className="grid grid-cols-7 gap-2">
                        {blanks.map(b => <div key={`blank-${b}`} className="h-24 bg-gray-50/50 dark:bg-gray-800/30 rounded-lg"></div>)}
                        {days.map(day => {
                            const dayEvents = getEventsForDay(day);
                            const isSelected = selectedDate?.getDate() === day && selectedDate?.getMonth() === currentDate.getMonth();
                            const isToday = new Date().getDate() === day && new Date().getMonth() === currentDate.getMonth() && new Date().getFullYear() === currentDate.getFullYear();

                            return (
                                <div
                                    key={day}
                                    onClick={() => setSelectedDate(new Date(currentDate.getFullYear(), currentDate.getMonth(), day))}
                                    className={`h-24 p-2 border rounded-lg cursor-pointer transition-colors relative overflow-hidden group ${
                                        isSelected ? "border-blue-500 ring-2 ring-blue-100 dark:ring-blue-800" : "border-gray-100 dark:border-gray-700 hover:border-blue-300"
                                    } ${isToday ? "bg-blue-50/30 dark:bg-blue-900/20" : "bg-white dark:bg-gray-800/50"}`}
                                >
                                    <span className={`text-sm font-bold ${isToday ? "text-blue-600 dark:text-blue-400" : "text-gray-700 dark:text-gray-300"}`}>{day}</span>
                                    
                                    <div className="mt-1 space-y-1">
                                        {dayEvents.slice(0, 3).map(ev => (
                                            <div key={ev.id} className={`text-[10px] px-1 py-0.5 rounded truncate ${
                                                ev.type === 'session' ? 'bg-blue-100 text-blue-700' :
                                                ev.type === 'deadline' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                                            }`}>
                                                {ev.title}
                                            </div>
                                        ))}
                                        {dayEvents.length > 3 && (
                                            <div className="text-[10px] text-gray-400 dark:text-gray-500">+{dayEvents.length - 3} mais</div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Sidebar Details */}
                <div className="space-y-6">
                    <Card className="p-6">
                        <h3 className="font-bold text-gray-900 dark:text-gray-100 mb-4 flex items-center">
                            <CalendarIcon className="w-5 h-5 mr-2 text-blue-600" />
                            {selectedDate ? selectedDate.toLocaleDateString('pt-BR') : "Eventos do Mês"}
                        </h3>
                        
                        <div className="space-y-4 max-h-[500px] overflow-y-auto">
                            {(selectedDate 
                                ? getEventsForDay(selectedDate.getDate()) 
                                : events
                            ).length === 0 ? (
                                <p className="text-gray-500 dark:text-gray-400 text-sm text-center py-8">Nenhum evento para este período.</p>
                            ) : (
                                (selectedDate ? getEventsForDay(selectedDate.getDate()) : events).map(ev => (
                                    <div key={ev.id} className="flex gap-3 items-start p-3 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg transition-colors border-l-2 border-transparent hover:border-blue-500">
                                        <div className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                                            ev.type === 'session' ? 'bg-blue-500' :
                                            ev.type === 'deadline' ? 'bg-red-500' : 'bg-green-500'
                                        }`} />
                                        <div>
                                            <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100">{ev.title}</h4>
                                            <div className="flex items-center text-xs text-gray-500 dark:text-gray-400 mt-1">
                                                <Clock className="w-3 h-3 mr-1" />
                                                {new Date(ev.start).toLocaleTimeString('pt-BR', {hour: '2-digit', minute:'2-digit'})}
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </Card>

                    <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-xl border border-blue-100 dark:border-blue-800">
                        <h4 className="text-sm font-bold text-blue-800 dark:text-blue-300 mb-2">Próximas Entregas</h4>
                        <ul className="space-y-2">
                            {events.filter(e => e.type === 'deadline').slice(0, 3).map(e => (
                                <li key={e.id} className="text-xs text-blue-700 dark:text-blue-300 flex justify-between">
                                    <span>{e.title}</span>
                                    <span className="font-medium">{new Date(e.start).toLocaleDateString()}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </div>

            {/* Add Event Modal */}
            <AnimatePresence>
                {showAddModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-white dark:bg-gray-900 rounded-xl shadow-xl max-w-md w-full p-6"
                        >
                            <h2 className="text-xl font-bold mb-4 text-gray-900 dark:text-gray-100">Adicionar Evento Pessoal</h2>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Título</label>
                                    <input
                                        type="text"
                                        className="w-full border dark:border-gray-700 rounded-lg p-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                                        value={newEventTitle}
                                        onChange={e => setNewEventTitle(e.target.value)}
                                        placeholder="Ex: Estudar para prova"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Data</label>
                                    <input
                                        type="date"
                                        className="w-full border dark:border-gray-700 rounded-lg p-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                                        value={selectedDate ? selectedDate.toISOString().split('T')[0] : ""}
                                        onChange={e => setSelectedDate(new Date(e.target.value))}
                                    />
                                </div>
                                <div className="flex justify-end gap-2 pt-4">
                                    <Button variant="outline" onClick={() => setShowAddModal(false)}>Cancelar</Button>
                                    <Button onClick={handleAddEvent}>Salvar</Button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
