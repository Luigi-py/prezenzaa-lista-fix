"use client";

import { useState, useEffect } from "react";
import { FileText, Video, Image as ImageIcon, Link as LinkIcon, Download, Search, Filter } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { motion } from "framer-motion";
import { useToast } from "@/contexts/ToastContext";

interface Material {
    id: string;
    title: string;
    type: "pdf" | "video" | "image" | "link";
    url: string;
    className: string;
    classDate: string;
    size?: string;
}

export default function MaterialsPage() {
    const [materials, setMaterials] = useState<Material[]>([]);
    const { addToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [filterType, setFilterType] = useState<"all" | "pdf" | "video" | "image">("all");
    const [downloading, setDownloading] = useState<string | null>(null);
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        fetchMaterials();
    }, []);

    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (downloading) {
            interval = setInterval(() => {
                setProgress((prev) => (prev >= 100 ? 100 : prev + 10));
            }, 200);
        }
        return () => clearInterval(interval);
    }, [downloading]);

    useEffect(() => {
        if (progress === 100 && downloading) {
            addToast("Download concluído!", "success");
            setDownloading(null);
            setProgress(0);
        }
    }, [progress, downloading, addToast]);

    const fetchMaterials = async () => {
        try {
            const res = await fetch("/api/v1/student/materials");
            const json = await res.json();
            setMaterials(json.data);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const handleDownload = (id: string) => {
        if (downloading) return;
        setDownloading(id);
        setProgress(0);
    };

    const filteredMaterials = materials.filter(mat => {
        const matchesSearch = mat.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              mat.className.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesFilter = filterType === "all" || mat.type === filterType;
        return matchesSearch && matchesFilter;
    });

    const getIcon = (type: string) => {
        switch (type) {
            case "pdf": return <FileText className="w-6 h-6 text-red-500" />;
            case "video": return <Video className="w-6 h-6 text-blue-500" />;
            case "image": return <ImageIcon className="w-6 h-6 text-purple-500" />;
            default: return <LinkIcon className="w-6 h-6 text-gray-500" />;
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Materiais Didáticos</h1>
                    <p className="text-gray-500 dark:text-gray-400">Acesse e baixe conteúdos de suas aulas.</p>
                </div>
                
                <div className="flex gap-2 w-full md:w-auto">
                    <select 
                        value={filterType}
                        onChange={(e) => setFilterType(e.target.value as any)}
                        className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 text-sm rounded-lg p-2.5"
                    >
                        <option value="all">Todos os Tipos</option>
                        <option value="pdf">PDFs</option>
                        <option value="video">Vídeos</option>
                        <option value="image">Imagens</option>
                    </select>
                </div>
            </div>

            <div className="relative">
                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                    <Search className="w-5 h-5 text-gray-400" />
                </div>
                <Input 
                    placeholder="Pesquisar material..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                />
            </div>

            {loading ? (
                <div className="space-y-4">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="h-20 bg-gray-100 rounded-xl animate-pulse"></div>
                    ))}
                </div>
            ) : filteredMaterials.length === 0 ? (
                <div className="text-center py-12 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
                    <FileText className="w-12 h-12 mx-auto text-gray-300 dark:text-gray-600 mb-2" />
                    <p className="text-gray-500 dark:text-gray-400">Nenhum material encontrado.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredMaterials.map((mat, index) => (
                        <motion.div
                            key={mat.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.05 }}
                        >
                            <Card className="h-full hover:shadow-md transition-shadow group relative overflow-hidden">
                                <div className="p-5 flex flex-col h-full">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                            {getIcon(mat.type)}
                                        </div>
                                        <span className="text-xs font-medium text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded">
                                            {mat.type.toUpperCase()}
                                        </span>
                                    </div>
                                    
                                    <div className="flex-1">
                                        <h3 className="font-bold text-gray-900 dark:text-gray-100 line-clamp-2 mb-1" title={mat.title}>{mat.title}</h3>
                                        <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-1">{mat.className}</p>
                                    </div>

                                    <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between">
                                        <span className="text-xs text-gray-400 dark:text-gray-500">{new Date(mat.classDate).toLocaleDateString()}</span>
                                        
                                        <div className="flex items-center gap-2">
                                            {/* Rule 1: Files published via URL are displayed in integrated viewer (new tab) without direct download option (unless PDF) */}
                                            <a 
                                                href={mat.url} 
                                                target="_blank" 
                                                rel="noopener noreferrer" 
                                                className="px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
                                            >
                                                Visualizar
                                            </a>
                                            
                                            {/* Rule 2 & 4: Download functionality exclusively for PDF files. Remove buttons for others. */}
                                            {mat.type === 'pdf' && (
                                                <button 
                                                    onClick={() => handleDownload(mat.id)}
                                                    disabled={downloading === mat.id}
                                                    className="p-2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 relative"
                                                    title="Download (PDF)"
                                                >
                                                    {downloading === mat.id ? (
                                                        <div className="w-5 h-5 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
                                                    ) : (
                                                        <Download className="w-5 h-5" />
                                                    )}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    
                                    {downloading === mat.id && (
                                        <div className="absolute bottom-0 left-0 h-1 bg-blue-500 transition-all duration-300" style={{ width: `${progress}%` }}></div>
                                    )}
                                </div>
                            </Card>
                        </motion.div>
                    ))}
                </div>
            )}
        </div>
    );
}
