import OpenAI from "openai";

interface CommandResult {
  playerId: number;
  team: string;
  eventType: string;
  points?: number;
  rebounds?: number;
  assists?: number;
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
          Debes extraer: el número del jugador, el equipo y la acción (puntos, rebotes, asistencias o faltas).
          Responde con un JSON que incluya:
          - playerId: número del jugador
          - team: equipo del jugador (home/away)
          - eventType: descripción de la acción
          - points: número de puntos (si es una anotación)
          - rebounds: número de rebotes (si es un rebote)
          - assists: número de asistencias (si es una asistencia)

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

    if (!response.choices[0].message.content) {
      console.error("OpenAI returned empty content");
      return null;
    }

    const result = JSON.parse(response.choices[0].message.content);
    return result as CommandResult;
  } catch (error) {
    console.error("Error interpretando comando:", error);
    return null;
  }
}