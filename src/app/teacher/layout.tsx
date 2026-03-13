"use client";

import { BookOpen, Users, BarChart, Bell, Calendar, Settings } from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { logout } from "@/actions/auth";

export default function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
      await logout();
      router.push("/");
  };

  const isActive = (path: string) => {
      if (path === "/teacher" && pathname === "/teacher") return true;
      if (path !== "/teacher" && pathname?.startsWith(path)) return true;
      return false;
  };

  const linkClass = (path: string) => `flex items-center px-4 py-3 text-sm font-medium rounded-lg ${isActive(path) ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"}`;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 hidden md:flex flex-col">
        <div className="p-6 border-b border-gray-100 dark:border-gray-800">
          <h1 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">Prezenzaa</h1>
          <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold uppercase tracking-wider">Console do Professor</span>
        </div>
        
        <nav className="flex-1 p-4 space-y-1">
          <Link href="/teacher" className={linkClass("/teacher")}>
            <BookOpen className="w-5 h-5 mr-3" />
            Dashboard
          </Link>
          {/* <Link href="/teacher/classes" className={linkClass("/teacher/classes")}>
            <Settings className="w-5 h-5 mr-3" />
            Configurar Turmas
          </Link> Removed as per request */}
          <Link href="/teacher/students" className={linkClass("/teacher/students")}>
            <Users className="w-5 h-5 mr-3" />
            Estudantes
          </Link>
          <Link href="/teacher/notices" className={linkClass("/teacher/notices")}>
            <Bell className="w-5 h-5 mr-3" />
            Mural de Recados
          </Link>
          <Link href="/teacher/agenda" className={linkClass("/teacher/agenda")}>
            <Calendar className="w-5 h-5 mr-3" />
            Agenda
          </Link>
          <Link href="/teacher/reports" className={linkClass("/teacher/reports")}>
            <BarChart className="w-5 h-5 mr-3" />
            Relatórios
          </Link>
        </nav>

        <div className="p-4 border-t border-gray-100 dark:border-gray-800">
          <div className="flex items-center">
            <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-700 dark:text-blue-300 font-bold text-xs">
              PL
            </div>
            <div className="ml-3 cursor-pointer" onClick={handleLogout}>
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100">Prof. Leonardo</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 hover:text-red-500 dark:hover:text-red-400">Sair</p>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
}
