import { BookOpen, Users, BarChart } from "lucide-react";

export default function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-200 hidden md:flex flex-col">
        <div className="p-6 border-b border-gray-100">
          <h1 className="text-xl font-bold tracking-tight text-gray-900">Prezenzaa</h1>
          <span className="text-xs text-blue-600 font-semibold uppercase tracking-wider">Teacher Console</span>
        </div>
        
        <nav className="flex-1 p-4 space-y-1">
          <a href="/teacher" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg bg-blue-50 text-blue-700">
            <BookOpen className="w-5 h-5 mr-3" />
            Minhas Turmas
          </a>
          <a href="/teacher/students" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-gray-700 hover:bg-gray-50">
            <Users className="w-5 h-5 mr-3" />
            Alunos
          </a>
          <a href="/teacher/reports" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-gray-700 hover:bg-gray-50">
            <BarChart className="w-5 h-5 mr-3" />
            Relatórios
          </a>
        </nav>

        <div className="p-4 border-t border-gray-100">
          <div className="flex items-center">
            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-xs">
              PL
            </div>
            <div className="ml-3">
              <p className="text-sm font-medium text-gray-900">Prof. Leonardo</p>
              <p className="text-xs text-gray-500">Sair</p>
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
