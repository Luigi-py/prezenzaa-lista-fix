import "server-only";

const BASE_URL = process.env.EVOLUTION_API_URL || "https://evolution.profleonardoalves.com";
const TOKEN = process.env.EVOLUTION_API_TOKEN || "88D3428DF94B-47D0-9858-DF970277F676";
const INSTANCE_ID = process.env.EVOLUTION_INSTANCE_ID || "TESTE";

export async function sendWhatsAppMessage(to: string, message: string, instanceId: string = INSTANCE_ID) {
    try {
        // Ensure international prefix 55 if not present
        const cleanNumber = to.replace(/\D/g, "");
        const formattedNumber = cleanNumber.startsWith("55") ? cleanNumber : `55${cleanNumber}`;
        
        // Evolution API endpoint for sending text
        const url = `${BASE_URL}/message/sendText/${instanceId}`;
        
        const body = {
            number: formattedNumber,
            text: message,
            options: {
                delay: 1200,
                presence: "composing",
                linkPreview: true
            }
        };

        const response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "apikey": TOKEN
            },
            body: JSON.stringify(body)
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error("WhatsApp API Error:", errorText);
            return { success: false, error: errorText };
        }

        const data = await response.json();
        return { success: true, data };

    } catch (error) {
        console.error("WhatsApp Send Error:", error);
        return { success: false, error: error };
    }
}
