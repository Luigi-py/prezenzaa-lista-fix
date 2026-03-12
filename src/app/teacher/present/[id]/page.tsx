"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { getSessionDetails } from "@/actions/teacher";

const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), { ssr: false });

interface GraphNode {
  id: string;
  name: string;
  val: number;
  color: string;
}

interface GraphLink {
  source: string;
  target: string;
}

export default function ProjectorPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const sessionId = params.id as string;
  const pinFromUrl = searchParams.get("pin");
  
  const [data, setData] = useState<{ nodes: GraphNode[], links: GraphLink[] }>({ nodes: [], links: [] });
  const [pin, setPin] = useState(pinFromUrl || "......");

  useEffect(() => {
    if (!sessionId) return;

    const fetchSession = async () => {
        const details = await getSessionDetails(sessionId);
        if (details) {
            if (!pinFromUrl) setPin(details.accessCode);

            const newNodes: GraphNode[] = details.presentStudents.map((student, index) => ({
                id: student.id,
                name: student.locationCaptured === false ? `${student.name} 📍❌` : student.name,
                val: (student.xp / 100) + 5, // Size based on XP, minimum 5
                color: student.locationCaptured === false ? "#f97316" : (index < 5 ? "#fbbf24" : "#60a5fa"), // Orange for no-location, Gold for early birds, Blue for others
            }));

            setData(prev => {
                const existingIds = new Set(prev.nodes.map(n => n.id));
                const nodesToAdd = newNodes.filter(n => !existingIds.has(n.id));
                
                if (nodesToAdd.length === 0 && prev.nodes.length === newNodes.length) {
                    return prev;
                }

                // Create links for new nodes to existing nodes to form clusters
                const newLinks = [...prev.links];
                const allNodes = [...prev.nodes, ...nodesToAdd];
                
                nodesToAdd.forEach(node => {
                    if (prev.nodes.length > 0) {
                        // Link to a random existing node
                        const target = prev.nodes[Math.floor(Math.random() * prev.nodes.length)].id;
                        newLinks.push({ source: node.id, target });
                    }
                });

                return {
                    nodes: allNodes,
                    links: newLinks
                };
            });
        }
    };

    // Initial fetch
    fetchSession();

    // Polling every 3 seconds
    const interval = setInterval(fetchSession, 3000);

    return () => clearInterval(interval);
  }, [sessionId, pinFromUrl]);

  return (
    <div className="bg-black w-screen h-screen overflow-hidden relative text-white flex items-center justify-center">
      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center z-10 pointer-events-none">
        <h1 className="text-[12rem] font-black tracking-tighter leading-none text-white opacity-90 drop-shadow-[0_0_30px_rgba(255,255,255,0.5)]">
          {pin}
        </h1>
        <p className="text-3xl font-light tracking-[1em] uppercase text-blue-400 mt-4">
          prezenzaa.com
        </p>
      </div>

      <div className="absolute inset-0">
        <ForceGraph2D
          graphData={data}
          nodeLabel="name"
          nodeColor={(node: any) => node.color}
          backgroundColor="#000000"
          nodeRelSize={8}
          linkColor={() => "rgba(255,255,255,0.2)"}
          d3AlphaDecay={0.02}
          d3VelocityDecay={0.3}
        />
      </div>
      
      <div className="absolute bottom-8 right-8 text-right">
        <p className="text-xl font-bold">{data.nodes.length} Students</p>
        <p className="text-sm text-gray-500">Live Attendance</p>
      </div>
    </div>
  );
}
