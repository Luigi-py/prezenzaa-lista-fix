"use client";

import { useRef, useEffect, useState } from "react";
import html2canvas from "html2canvas";
import { ArrowLeft, Download, Linkedin, Share2, Loader2, Camera, Upload as UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useRouter } from "next/navigation";
import { getSession } from "@/actions/auth";
import { getStudentData } from "@/actions/student";
import { useToast } from "@/contexts/ToastContext";
import { ImageCropper } from "@/components/ui/ImageCropper";

export default function IDCardPage() {
  const cardRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { addToast } = useToast();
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
  const [tempImage, setTempImage] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const session = await getSession();
        if (!session || session.role?.toUpperCase() !== "STUDENT") {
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

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > 5 * 1024 * 1024) { // 5MB Limit (higher for crop source)
          addToast("A imagem deve ter no máximo 5MB.", "warning");
          return;
      }

      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          addToast("Formato inválido. Use JPG, PNG ou WEBP.", "warning");
          return;
      }

      const reader = new FileReader();
      reader.onload = () => {
          setTempImage(reader.result as string);
      };
      reader.readAsDataURL(file);
      e.target.value = ""; // Reset input
  };

  const handleCropComplete = async (croppedBlob: Blob) => {
      setTempImage(null);
      setUploading(true);
      
      const formData = new FormData();
      formData.append("file", croppedBlob, "profile.jpg");
      
      try {
          const res = await fetch("/api/v1/student/upload-avatar", {
              method: "POST",
              body: formData
          });

          if (!res.ok) throw new Error("Upload failed");
          
          const data = await res.json();
          
          setUserData(prev => prev ? { ...prev, profilePhoto: data.url } : null);
          addToast("Foto atualizada com sucesso!", "success");
          
      } catch (error) {
          console.error(error);
          addToast("Erro ao enviar foto. Tente novamente.", "error");
      } finally {
          setUploading(false);
      }
  };

  /** Convert an external URL to a base64 data URL to bypass CORS on html2canvas */
  const toBase64 = (url: string): Promise<string> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext("2d")!.drawImage(img, 0, 0);
        resolve(c.toDataURL("image/png"));
      };
      img.onerror = reject;
      img.src = url + (url.includes("?") ? "&" : "?") + "_nocache=" + Date.now();
    });

  const handleDownload = async () => {
    if (!cardRef.current) return;

    try {
      // Pre-convert the external logo to base64 so html2canvas can draw it
      const logoImg = cardRef.current.querySelector<HTMLImageElement>("img[data-logo]");
      if (logoImg && logoImg.src.startsWith("http")) {
        try {
          logoImg.src = await toBase64(logoImg.src);
        } catch {
          // If conversion fails, continue anyway
        }
      }

      const canvas = await html2canvas(cardRef.current, {
        scale: 3,
        backgroundColor: null,
        useCORS: true,
        allowTaint: false,
        logging: false,
      });

      canvas.toBlob((blob) => {
        if (!blob) { addToast("Erro ao gerar imagem.", "error"); return; }
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.download = `prezenzaa-id-${userData?.matricula}.png`;
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }, "image/png", 1.0);
    } catch (err) {
      console.error("Export failed", err);
      addToast("Erro ao baixar imagem. Tente novamente.", "error");
    }
  };

  const handleShare = async () => {
    if (!cardRef.current) return;

    try {
      const canvas = await html2canvas(cardRef.current, {
        scale: 2,
        backgroundColor: null,
        useCORS: true,
        allowTaint: false,
        logging: false,
      });

      canvas.toBlob(async (blob) => {
        if (!blob) { addToast("Erro ao gerar imagem.", "error"); return; }

        const file = new File([blob], `prezenzaa-id-${userData?.matricula}.png`, { type: "image/png" });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: "Carteirinha Prezenzaa",
            text: `Minha carteirinha de estudante — ${userData?.name}`,
            files: [file],
          });
        } else {
          // Fallback: download the file
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.download = `prezenzaa-id-${userData?.matricula}.png`;
          link.href = url;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          addToast("Compartilhamento não suportado. Imagem baixada.", "info");
        }
      }, "image/png", 1.0);
    } catch (err) {
      console.error("Share failed", err);
      addToast("Erro ao compartilhar. Tente novamente.", "error");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100 dark:bg-gray-950">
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
    <div className="p-4 min-h-screen bg-gray-100 dark:bg-gray-950 flex flex-col">
      <header className="flex items-center mb-6">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-200 dark:hover:bg-gray-800 rounded-full">
          <ArrowLeft className="w-5 h-5 text-gray-700 dark:text-gray-300" />
        </button>
        <h1 className="ml-4 text-xl font-bold text-gray-900 dark:text-gray-100">Carteirinha Digital</h1>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center mb-8 gap-6">
        <div 
          ref={cardRef}
          className="w-full max-w-[320px] aspect-[3/4] rounded-3xl px-6 pt-6 pb-3 text-white shadow-2xl relative overflow-hidden flex flex-col transition-colors duration-500"
          style={cardColorStyle}
        >
          {/* Holographic/Background Effect */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-white/5 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2" />

          <div className="relative z-10 flex flex-col h-full items-center text-center">
            <div className="relative group">
                <div className="w-24 h-24 rounded-full border-4 border-white/30 mb-3 bg-gray-200 overflow-hidden shadow-lg relative">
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
                           onChange={handlePhotoSelect}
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
            
            <h2 className="text-xl font-bold mb-1 truncate max-w-full px-2">{userData.name}</h2>
            <p className="text-blue-100 text-sm mb-3">{userData.course || "Curso não definido"}</p>
            
            <div className="w-full bg-white/10 backdrop-blur-sm rounded-xl p-2 mb-3">
              <p className="text-[10px] uppercase tracking-widest text-blue-200 mb-0.5">Matrícula</p>
              <p className="font-mono text-lg tracking-wider">{userData.matricula}</p>
            </div>

            <div className="flex gap-2 justify-center mb-2 flex-wrap content-start min-h-[40px]">
              {userData.badges && userData.badges.length > 0 ? (
                userData.badges.slice(0, 4).map((badge, i) => (
                  <span 
                    key={i} 
                    className="px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider shadow-sm flex items-center gap-1"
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

            <div className="mt-auto w-full flex items-end justify-between px-0.5 relative translate-y-[30%]">
                {userData.linkedinUrl ? (
                  <div className="flex items-center text-blue-200 text-[10px] truncate max-w-[50%] mb-2">
                    <Linkedin className="w-3 h-3 mr-1 flex-shrink-0" />
                    <span className="truncate">{userData.linkedinUrl.replace("https://", "").replace("www.linkedin.com/in/", "")}</span>
                  </div>
                ) : <div></div>}
                
                <div className="flex items-center gap-2 opacity-90">
                     <img
                        src="https://ww2.inf.ufg.br/files/uploads/INF-03.png"
                        alt="INF UFG"
                        data-logo="true"
                        crossOrigin="anonymous"
                        className="h-20 object-contain filter brightness-0 invert"
                     />
                     <span className="font-bold text-sm tracking-tighter text-white/80">Prezenzaa</span>
                </div>
            </div>
          </div>
        </div>

        <div className="text-center text-sm text-gray-500 dark:text-gray-400 max-w-xs">
            <p>Toque na foto para alterar.</p>
            <p className="text-xs mt-1">Formatos: JPG, PNG, WEBP (Máx 2MB)</p>
        </div>
      </div>

      <div className="space-y-3">
        <Button onClick={handleDownload} className="w-full bg-blue-600 hover:bg-blue-700">
          <Download className="w-4 h-4 mr-2" />
          Baixar Carteirinha (HD)
        </Button>
        <Button variant="outline" onClick={handleShare} className="w-full">
          <Share2 className="w-4 h-4 mr-2" />
          Compartilhar
        </Button>
      </div>

      {tempImage && (
        <ImageCropper 
            imageSrc={tempImage}
            onCropComplete={handleCropComplete}
            onCancel={() => setTempImage(null)}
        />
      )}
    </div>
  );
}