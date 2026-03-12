"use client";

import { useEffect, useState } from "react";
import { checkEnvVars, testFirebaseAdmin } from "@/actions/diagnose";

export default function DiagnosePage() {
    const [status, setStatus] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function run() {
            try {
                const envs = await checkEnvVars();
                const adminTest = await testFirebaseAdmin();
                setStatus({ envs, adminTest });
            } catch (error: any) {
                setStatus({ error: error.message });
            } finally {
                setLoading(false);
            }
        }
        run();
    }, []);

    if (loading) return <div className="p-8">Diagnosticando...</div>;

    return (
        <div className="p-8 max-w-2xl mx-auto">
            <h1 className="text-2xl font-bold mb-4">Diagnóstico de Ambiente</h1>
            
            <div className="space-y-4">
                <div className="p-4 border rounded bg-gray-50">
                    <h2 className="font-bold">Variáveis de Ambiente</h2>
                    <pre className="text-xs mt-2">{JSON.stringify(status?.envs, null, 2)}</pre>
                    
                    {status?.envs?.hasQuotes_API_KEY && (
                        <p className="text-red-600 font-bold mt-2">❌ ALERTA: NEXT_PUBLIC_FIREBASE_API_KEY contém aspas extras!</p>
                    )}
                    {status?.envs?.hasQuotes_PRIVATE_KEY && (
                        <p className="text-red-600 font-bold mt-2">❌ ALERTA: FIREBASE_PRIVATE_KEY contém aspas extras!</p>
                    )}
                </div>

                <div className="p-4 border rounded bg-gray-50">
                    <h2 className="font-bold">Teste de Conexão (Admin)</h2>
                    <pre className="text-xs mt-2">{JSON.stringify(status?.adminTest, null, 2)}</pre>
                </div>
            </div>
        </div>
    );
}
