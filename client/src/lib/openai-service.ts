import OpenAI from "openai";

interface CommandResult {
  playerId: number;
  eventType: string;
  points?: number;
  rebounds?: number;
}

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  dangerouslyAllowBrowser: true // Necesario para usar en el frontend
});

export async function interpretVoiceCommand(command: string): Promise<CommandResult | null> {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo-0125",
      messages: [
        {
          role: "system",
          content: `Eres un asistente especializado en interpretar comandos de voz para un juego de baloncesto.
          Debes extraer: el número del jugador, y la acción (puntos o rebotes).
          Responde con un JSON que incluya:
          - playerId: número del jugador
          - eventType: descripción de la acción
          - points: número de puntos (si es una anotación)
          - rebounds: número de rebotes (si es un rebote)

          Solo responde con el JSON, sin texto adicional.
          Si no puedes interpretar el comando, responde null.`
        },
        {
          role: "user",
          content: command
        }
      ],
      response_format: { type: "json_object" }
    });

    const result = JSON.parse(response.choices[0].message.content);
    return result;
  } catch (error) {
    console.error("Error interpretando comando:", error);
    return null;
  }
}