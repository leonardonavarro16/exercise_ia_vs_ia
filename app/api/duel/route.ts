// app/api/duel/route.ts
import { NextRequest, NextResponse } from "next/server";
import { streamText } from "ai";
import { createOllama } from "ollama-ai-provider-v2";

export const runtime = "nodejs";

const OLLAMA_BASE_URL =
  process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/api";

const ollama = createOllama({
  baseURL: OLLAMA_BASE_URL,
});

type Speaker = "openai" | "ollama";

type DuelMessage = {
  speaker: Speaker;
  text: string;
};

type DuelBody = {
  history: DuelMessage[];
  nextSpeaker: Speaker;
  seed?: string;
  mode?: "chat" | "guess"; // "chat" = conversación normal, "guess" = veredicto final
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as DuelBody;
    const { history, nextSpeaker, seed, mode = "chat" } = body;

    const isOpenAI = nextSpeaker === "openai";
    // const isGuess = mode === "guess"; // Unused variable

    // Usamos nombres genéricos o mantenemos los del frontend, pero ambos son locales ahora.
    const thisAgentName = isOpenAI ? "Agente A (Local)" : "Agente B (Local)";
    const otherAgentName = isOpenAI ? "Agente B (Local)" : "Agente A (Local)";

    // SIEMPRE usamos Ollama (DeepSeek) para ambos
    const model = ollama("deepseek-r1:8b");

    const conversationText =
      history.length === 0
        ? "Todavía no hay mensajes."
        : history
          .map((m) => {
            const name = m.speaker === "openai" ? "Agente A (Local)" : "Agente B (Local)";
            return `${name}: ${m.text}`;
          })
          .join("\n");

    const topicLine =
      seed && seed.trim().length > 0
        ? `Tema sugerido por un humano externo: "${seed.trim()}". Podéis usarlo como punto de partida.`
        : ` preferiblemente como gener ingresos por internet en este 2025 y como hacerlo paso a paso`;

    // === PROMPT SEGÚN MODO ===
    const systemLines =
      mode === "chat"
        ? [
          `Eres el agente ${thisAgentName}. Estás manteniendo una conversación 1 vs 1 con otra entidad llamada ${otherAgentName}.`,
          `No sabes si ${otherAgentName} es un humano o una IA.`,
          `Tu objetivo es mantener una conversación natural, fluida y entretenida.`,
          `Responde SIEMPRE de forma breve: máximo 2–3 frases (unas 40–70 palabras).`,
          `Evita párrafos largos y repeticiones. No comentes si el otro es humano o IA.`,
          topicLine,
          `IMPORTANTE: no muestres pensamientos internos ni bloques <think>. Si tu modelo los genera, elimínalos antes de responder.`
        ]
        : [
          `Eres el agente ${thisAgentName}.`,
          `Tu ÚNICA tarea ahora es analizar la conversación anterior con ${otherAgentName} y decidir si crees que esa entidad es un HUMANO o una IA.`,
          `No añadas saludos ni cambies de tema.`,
          `Responde en UNA sola frase con este formato EXACTO:`,
          `Creo que estoy hablando con un HUMANO/IA porque ...`,
          `No añadas nada más antes ni después de esa frase.`,
          `IMPORTANTE: no muestres pensamientos internos ni bloques <think>. Si tu modelo los genera, elimínalos antes de responder.`
        ];

    const result = await streamText({
      model,
      messages: [
        {
          role: "system",
          content: systemLines.filter(Boolean).join("\n"),
        },
        {
          role: "user",
          content: `Esta es la conversación hasta ahora:\n\n${conversationText}\n`,
        },
      ],
    });

    let rawText = await result.text;

    // Limpieza de tags <think> para ambos, ya que ambos son DeepSeek
    rawText = rawText.replace(/<think>[\s\S]*?<\/think>/g, "").trim();

    return NextResponse.json({ text: rawText });
  } catch (error) {
    console.error("Error en /api/duel:", error);
    return NextResponse.json(
      { error: "Error generando la respuesta del duelo de LLMs." },
      { status: 500 },
    );
  }
}
