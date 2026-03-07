"use client";

import { useRef, useEffect, useState } from "react";
import html2canvas from "html2canvas";
import { ArrowLeft, Download, Linkedin, Share2, Loader2 } from "lucide-react";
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
    badges: string[];
    linkedinUrl?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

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

  const handleDownload = async () => {
    if (!cardRef.current) return;
    
    try {
      const canvas = await html2canvas(cardRef.current, {
        scale: 2,
        backgroundColor: null,
        useCORS: true, // Important for external images like dicebear
      });
      
      const link = document.createElement("a");
      link.download = `prezenzaa-id-${userData?.matricula}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (err) {
      console.error("Export failed", err);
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

  return (
    <div className="p-4 min-h-screen bg-gray-100 flex flex-col">
      <header className="flex items-center mb-6">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-200 rounded-full">
          <ArrowLeft className="w-5 h-5 text-gray-700" />
        </button>
        <h1 className="ml-4 text-xl font-bold text-gray-900">Carteirinha Digital</h1>
      </header>

      <div className="flex-1 flex items-center justify-center mb-8">
        <div 
          ref={cardRef}
          className="w-full max-w-[320px] aspect-[3/4] bg-gradient-to-br from-blue-600 to-indigo-900 rounded-3xl p-6 text-white shadow-2xl relative overflow-hidden flex flex-col"
        >
          {/* Holographic/Background Effect */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-purple-500/20 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2" />

          <div className="relative z-10 flex flex-col h-full items-center text-center">
            <div className="w-24 h-24 rounded-full border-4 border-white/30 mb-4 bg-gray-200 overflow-hidden">
               {/* Avatar - using dicebear for consistent avatar generation based on name */}
               {/* eslint-disable-next-line @next/next/no-img-element */}
               <img 
                 src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(userData.name)}`} 
                 alt="Avatar" 
                 className="w-full h-full object-cover" 
                 crossOrigin="anonymous"
               />
            </div>
            
            <h2 className="text-2xl font-bold mb-1 truncate max-w-full px-2">{userData.name}</h2>
            <p className="text-blue-100 text-sm mb-6">Engenharia de Software</p>
            
            <div className="w-full bg-white/10 backdrop-blur-sm rounded-xl p-4 mb-6">
              <p className="text-xs uppercase tracking-widest text-blue-200 mb-1">Matrícula</p>
              <p className="font-mono text-xl tracking-wider">{userData.matricula}</p>
            </div>

            <div className="flex gap-2 justify-center mb-6 flex-wrap">
              {userData.badges && userData.badges.length > 0 ? (
                userData.badges.slice(0, 3).map((badge: string, i: number) => (
                  <span key={i} className="px-2 py-1 bg-white/20 rounded-md text-[10px] font-medium backdrop-blur-md">
                    {badge}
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
      </div>

      <div className="space-y-3">
        <Button onClick={handleDownload} className="w-full bg-blue-600 hover:bg-blue-700">
          <Download className="w-4 h-4 mr-2" />
          Baixar Imagem
        </Button>
        <Button variant="outline" className="w-full">
          <Share2 className="w-4 h-4 mr-2" />
          Compartilhar
        </Button>
      </div>
    </div>
  );
}
