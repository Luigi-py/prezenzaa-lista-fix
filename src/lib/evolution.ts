export async function sendWhatsAppMessage(number: string, message: string) {
  const evolutionUrl = "http://evolution.profleonardoalves.com";
  // These should be environment variables in a real app
  const instance = process.env.EVOLUTION_INSTANCE || "prezenzaa_instance"; 
  const apiKey = process.env.EVOLUTION_API_KEY || "evolution_api_key_here"; 

  try {
    const response = await fetch(`${evolutionUrl}/message/sendText/${instance}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": apiKey,
      },
      body: JSON.stringify({
        number,
        options: {
          delay: 1200,
          presence: "composing",
        },
        textMessage: {
          text: message,
        },
      }),
    });
    
    if (!response.ok) {
        console.error("Evolution API Error:", await response.text());
    }
  } catch (error) {
    console.error("WhatsApp send error", error);
  }
}
