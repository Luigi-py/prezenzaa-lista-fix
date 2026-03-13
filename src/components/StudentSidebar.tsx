"use client";

import { useState } from "react";
import { 
  Home, BookOpen, Calendar, GraduationCap, FileText, 
  Menu, X, LogOut, Bell, User, Settings, CheckCircle, CreditCard
} from "lucide-react";
import { useRouter, usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { logout } from "@/actions/auth";

/**
 * Props for the StudentSidebar component
 * @typedef {Object} StudentSidebarProps
 * @property {string} studentName - The full name of the student
 * @property {string} [studentPhoto] - URL to the student's profile photo
 * @property {string} [course] - The course the student is enrolled in
 */
interface StudentSidebarProps {
  studentName: string;
  studentPhoto?: string;
  course?: string;
}

/**
 * Responsive Sidebar Navigation for Student Area.
 * Displays a drawer on mobile and a fixed sidebar on desktop.
 * 
 * @param {StudentSidebarProps} props - Component props
 * @returns {JSX.Element} The sidebar component
 */
export default function StudentSidebar({ studentName, studentPhoto, course }: StudentSidebarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const menuItems = [
    { icon: Home, label: "Dashboard", href: "/student" },
    { icon: BookOpen, label: "Disciplinas", href: "/student/subjects" },
    { icon: Calendar, label: "Calendário", href: "/student/calendar" },
    { icon: GraduationCap, label: "Boletim", href: "/student/grades" },
    { icon: FileText, label: "Materiais", href: "/student/materials" },
    { icon: CheckCircle, label: "Frequência", href: "/student/attendance" },
    { icon: CreditCard, label: "Carteirinha", href: "/student/id-card" },
  ];

  /**
   * Handles user logout
   */
  const handleLogout = async () => {
      await logout();
  };

  return (
    <>
      {/* Mobile Header Bar */}
      <div className="fixed top-0 left-0 right-0 h-16 bg-white dark:bg-gray-900 shadow-sm dark:shadow-gray-900 border-b border-transparent dark:border-gray-800 z-40 flex items-center justify-between px-4 lg:hidden">
        <button onClick={() => setIsOpen(true)} className="p-2 text-gray-600 dark:text-gray-400">
          <Menu className="w-6 h-6" />
        </button>
        <span className="font-bold text-gray-800 dark:text-gray-200">Prezenzaa</span>
        <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
            {studentPhoto ? (
                <img src={studentPhoto} alt="Profile" className="w-full h-full object-cover" />
            ) : (
                <User className="w-5 h-5 m-1.5 text-gray-500 dark:text-gray-400" />
            )}
        </div>
      </div>

      {/* Overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-black/50 z-50 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar Drawer */}
      <motion.aside
        className={`fixed top-0 left-0 bottom-0 w-72 bg-white dark:bg-gray-900 shadow-2xl z-50 flex flex-col lg:translate-x-0 lg:static lg:shadow-none lg:border-r border-gray-100 dark:border-gray-800 ${
            isOpen ? "translate-x-0" : "-translate-x-full"
        } transition-transform duration-300 ease-in-out`}
        initial={false}
      >
        <div className="p-6 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center">
            <div>
                <h2 className="text-xl font-bold text-blue-600 dark:text-blue-400">Prezenzaa</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">Área do Estudante</p>
            </div>
            <button onClick={() => setIsOpen(false)} className="lg:hidden p-1 text-gray-400 dark:text-gray-500">
                <X className="w-6 h-6" />
            </button>
        </div>

        <div className="p-6 border-b border-gray-100 dark:border-gray-800 bg-blue-50/30 dark:bg-blue-900/10">
            <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-300 border-2 border-white dark:border-gray-700 shadow-sm overflow-hidden">
                    {studentPhoto ? (
                        <img src={studentPhoto} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                        <span className="font-bold text-lg">{studentName.charAt(0)}</span>
                    )}
                </div>
                <div>
                    <p className="font-bold text-gray-900 dark:text-gray-100 line-clamp-1">{studentName}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{course || "Estudante"}</p>
                </div>
            </div>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
            {menuItems.map((item) => {
                const isActive = pathname === item.href;
                return (
                    <button
                        key={item.href}
                        onClick={() => {
                            router.push(item.href);
                            setIsOpen(false);
                        }}
                        className={`w-full flex items-center px-4 py-3 rounded-xl transition-all ${
                            isActive
                                ? "bg-blue-600 text-white shadow-md shadow-blue-200 dark:shadow-blue-900/50"
                                : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                        }`}
                    >
                        <item.icon className={`w-5 h-5 mr-3 ${isActive ? "text-white" : "text-gray-400 dark:text-gray-500"}`} />
                        <span className="font-medium">{item.label}</span>
                    </button>
                );
            })}
        </nav>

        <div className="p-4 border-t border-gray-100 dark:border-gray-800 space-y-2">
            <button
                onClick={() => {
                    router.push("/student/settings");
                    setIsOpen(false);
                }}
                className={`w-full flex items-center px-4 py-2 text-sm rounded-lg ${
                    pathname === "/student/settings"
                        ? "bg-blue-600 text-white"
                        : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                }`}
            >
                <Settings className={`w-4 h-4 mr-3 ${pathname === "/student/settings" ? "text-white" : "text-gray-400 dark:text-gray-500"}`} /> Configurações
            </button>
            <button
                onClick={handleLogout}
                className="w-full flex items-center px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
            >
                <LogOut className="w-4 h-4 mr-3" /> Sair
            </button>
        </div>
      </motion.aside>
    </>
  );
}
