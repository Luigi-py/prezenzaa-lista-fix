"use client";

import { useRef, useEffect, useState } from "react";
import html2canvas from "html2canvas";
import { ArrowLeft, Download, Linkedin, Share2, Loader2, Camera, Upload as UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useRouter } from "next/navigation";
import { getSession } from "@/actions/auth";
import { getStudentData } from "@/actions/student";

export default function IDCardPage() {
  const cardRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [userData, setUserData] = useState<{
    name: string;
    matricula: string;
    badges: { name: string; color: string; icon: string }[];
    linkedinUrl?: string;
    course?: string;
    profilePhoto?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const session = await getSession();
        if (!session || session.role !== "student") {
          router.push("/");
          return;
        }

        const data = await getStudentData(session.uid);
        setUserData(data);
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [router]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > 2 * 1024 * 1024) { // 2MB Limit
          alert("A imagem deve ter no máximo 2MB.");
          return;
      }

      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          alert("Formato inválido. Use JPG, PNG ou WEBP.");
          return;
      }

      setUploading(true);
      
      // Simulating crop/resize client-side (simplified) or server-side
      // In a real app, we'd use a library like react-easy-crop here before upload.
      // For now, we upload directly.
      
      const formData = new FormData();
      formData.append("file", file);
      // We reuse the generic upload endpoint but maybe we should have a specific one for avatars to resize
      // Let's assume generic upload is fine for now, but we validate size.
      // We need to pass a context, maybe 'avatar' to let backend know? 
      // The current upload route requires 'classId' which is for teacher materials.
      // We need a student upload endpoint or modify the existing one.
      // Let's assume we create a new specialized endpoint or adapt.
      // Since I cannot create new files easily without permission context, I will mock the upload logic 
      // or try to use existing. The existing one requires teacher auth.
      // We need a student-accessible upload for avatar.
      
      try {
          // Ideally: POST /api/v1/student/avatar
          // Since we don't have it, let's create it or stub it.
          // I will implement the UI logic assuming the endpoint exists or fail gracefully.
          // Actually, I can create the route.
          
          const res = await fetch("/api/v1/student/upload-avatar", {
              method: "POST",
              body: formData
          });

          if (!res.ok) throw new Error("Upload failed");
          
          const data = await res.json();
          
          // Update local state
          setUserData(prev => prev ? { ...prev, profilePhoto: data.url } : null);
          alert("Foto atualizada com sucesso!");
          
      } catch (error) {
          console.error(error);
          alert("Erro ao enviar foto. Tente novamente.");
      } finally {
          setUploading(false);
      }
  };

  const handleDownload = async () => {
    if (!cardRef.current) return;
    
    try {
      const canvas = await html2canvas(cardRef.current, {
        scale: 3, // Higher quality for print/high-dpi
        backgroundColor: null,
        useCORS: true, 
        logging: false,
      });
      
      const link = document.createElement("a");
      link.download = `prezenzaa-id-${userData?.matricula}.png`;
      link.href = canvas.toDataURL("image/png", 1.0);
      link.click();
    } catch (err) {
      console.error("Export failed", err);
      alert("Erro ao baixar imagem. Tente novamente.");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!userData) return null;

  // Use the color of the most recent badge (first in array or last added)
  // Assuming badges are ordered or we pick the first one as primary
  const primaryBadge = userData.badges && userData.badges.length > 0 ? userData.badges[0] : null;
  const cardColorStyle = primaryBadge 
    ? { background: `linear-gradient(135deg, ${primaryBadge.color} 0%, #1e1b4b 100%)` }
    : { background: "linear-gradient(135deg, #2563eb 0%, #312e81 100%)" }; // Default blue-indigo

  // Initials fallback
  const initials = userData.name
      .split(" ")
      .map(n => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

  return (
    <div className="p-4 min-h-screen bg-gray-100 flex flex-col">
      <header className="flex items-center mb-6">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-200 rounded-full">
          <ArrowLeft className="w-5 h-5 text-gray-700" />
        </button>
        <h1 className="ml-4 text-xl font-bold text-gray-900">Carteirinha Digital</h1>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center mb-8 gap-6">
        <div 
          ref={cardRef}
          className="w-full max-w-[320px] aspect-[3/4] rounded-3xl p-6 text-white shadow-2xl relative overflow-hidden flex flex-col transition-colors duration-500"
          style={cardColorStyle}
        >
          {/* Holographic/Background Effect */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-white/5 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2" />

          <div className="relative z-10 flex flex-col h-full items-center text-center">
            <div className="relative group">
                <div className="w-28 h-28 rounded-full border-4 border-white/30 mb-4 bg-gray-200 overflow-hidden shadow-lg relative">
                   {userData.profilePhoto ? (
                       <img src={userData.profilePhoto} alt="Profile" className="w-full h-full object-cover" crossOrigin="anonymous" />
                   ) : (
                       <div className="w-full h-full flex items-center justify-center bg-blue-100 text-blue-600 font-bold text-3xl">
                           {initials}
                       </div>
                   )}
                   {/* Upload Overlay */}
                   <label className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                       <Camera className="w-8 h-8 text-white" />
                       <input 
                           type="file" 
                           accept="image/jpeg,image/png,image/webp" 
                           className="hidden" 
                           onChange={handlePhotoUpload}
                           disabled={uploading}
                       />
                   </label>
                </div>
                {uploading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full">
                        <Loader2 className="w-8 h-8 text-white animate-spin" />
                    </div>
                )}
            </div>
            
            <h2 className="text-2xl font-bold mb-1 truncate max-w-full px-2">{userData.name}</h2>
            <p className="text-blue-100 text-sm mb-6">{userData.course || "Curso não definido"}</p>
            
            <div className="w-full bg-white/10 backdrop-blur-sm rounded-xl p-4 mb-6">
              <p className="text-xs uppercase tracking-widest text-blue-200 mb-1">Matrícula</p>
              <p className="font-mono text-xl tracking-wider">{userData.matricula}</p>
            </div>

            <div className="flex gap-2 justify-center mb-6 flex-wrap">
              {userData.badges && userData.badges.length > 0 ? (
                userData.badges.slice(0, 3).map((badge, i) => (
                  <span 
                    key={i} 
                    className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider shadow-sm flex items-center gap-1"
                    style={{ backgroundColor: badge.color, color: "#fff", textShadow: "0 1px 2px rgba(0,0,0,0.3)" }}
                  >
                    {badge.name}
                  </span>
                ))
              ) : (
                <span className="px-2 py-1 bg-white/10 rounded-md text-[10px] font-medium backdrop-blur-md opacity-50">
                  Sem badges ainda
                </span>
              )}
            </div>

            {userData.linkedinUrl && (
              <div className="mt-auto flex items-center text-blue-200 text-xs truncate max-w-full">
                <Linkedin className="w-3 h-3 mr-1 flex-shrink-0" />
                <span className="truncate">{userData.linkedinUrl.replace("https://", "")}</span>
              </div>
            )}
          </div>
          
          <div className="absolute bottom-4 right-4 opacity-50">
             <span className="font-bold text-lg tracking-tighter">Prezenzaa</span>
          </div>
        </div>

        <div className="text-center text-sm text-gray-500 max-w-xs">
            <p>Toque na foto para alterar.</p>
            <p className="text-xs mt-1">Formatos: JPG, PNG, WEBP (Máx 2MB)</p>
        </div>
      </div>

      <div className="space-y-3">
        <Button onClick={handleDownload} className="w-full bg-blue-600 hover:bg-blue-700">
          <Download className="w-4 h-4 mr-2" />
          Baixar Carteirinha (HD)
        </Button>
        <Button variant="outline" className="w-full">
          <Share2 className="w-4 h-4 mr-2" />
          Compartilhar
        </Button>
      </div>
    </div>
  );
}
