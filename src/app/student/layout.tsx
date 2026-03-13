import { getStudentData } from "@/actions/student";
import { getSession } from "@/actions/auth";
import StudentSidebar from "@/components/StudentSidebar";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  
  // Basic mock if not logged in (middleware usually handles this)
  let studentData = { name: "Estudante", profilePhoto: undefined, course: "Curso" };
  
  if (session && session.uid) {
      const data = await getStudentData(session.uid);
      if (data) {
          studentData = { 
              name: data.name, 
              profilePhoto: data.profilePhoto,
              course: data.course
          };
      }
  }

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-950 overflow-hidden">
        {/* Sidebar for Desktop / Drawer for Mobile */}
        <div className="hidden lg:flex z-50">
             <StudentSidebar 
                studentName={studentData.name} 
                studentPhoto={studentData.profilePhoto} 
                course={studentData.course} 
             />
        </div>

        {/* Mobile Sidebar (controlled by hamburger inside) */}
        <div className="lg:hidden">
             <StudentSidebar 
                studentName={studentData.name} 
                studentPhoto={studentData.profilePhoto} 
                course={studentData.course} 
             />
        </div>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto relative w-full pt-16 lg:pt-0">
        <div className="max-w-5xl mx-auto p-4 md:p-8 pb-24">
            {children}
        </div>
      </main>
    </div>
  );
}
