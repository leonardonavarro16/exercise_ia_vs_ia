// components/duel.tsx
"use client";

import { useState } from "react";

import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";

import { MessageSquare, Sparkles } from "lucide-react";

type Speaker = "openai" | "ollama";

type DuelMessage = {
  id: string;
  speaker: Speaker;
  text: string;
};

const MAX_TURNS = 10;

function speakerLabel(speaker: Speaker) {
  return speaker === "openai" ? "OPENAI" : "OLLAMA";
}

// Colores neutros, mismo para ambos
function speakerBubbleClass(_speaker: Speaker) {
  return "bg-muted text-foreground";
}

export default function Duel() {
  const [history, setHistory] = useState<DuelMessage[]>([]);
  const [seed, setSeed] = useState("");
  const [running, setRunning] = useState(false);
  const [loadingSpeaker, setLoadingSpeaker] = useState<Speaker | null>(null);
  const [turnCount, setTurnCount] = useState(0);

  async function runFinalGuesses(currentHistory: DuelMessage[]) {
    // al terminar la conversación, cada modelo da su veredicto
    setRunning(true);
    let newHistory = currentHistory;

    for (const speaker of ["openai", "ollama"] as Speaker[]) {
      try {
        setLoadingSpeaker(speaker);

        const res = await fetch("/api/duel", {
          method: "POST",
          body: JSON.stringify({
            history: newHistory.map(({ speaker, text }) => ({
              speaker,
              text,
            })),
            nextSpeaker: speaker,
            seed,
            mode: "guess",
          }),
        });

        if (!res.ok) {
          console.error("Error en /api/duel (guess):", await res.text());
          continue;
        }

        const data = (await res.json()) as { text: string };

        const guessMsg: DuelMessage = {
          id: crypto.randomUUID(),
          speaker,
          text: data.text,
        };

        newHistory = [...newHistory, guessMsg];
        setHistory(newHistory);

        await new Promise((r) => setTimeout(r, 200));
      } catch (e) {
        console.error("Error en runFinalGuesses:", e);
      }
    }

    setLoadingSpeaker(null);
    setRunning(false);
  }

  async function runTurn(
    nextSpeaker: Speaker,
    remaining: number,
    currentHistory: DuelMessage[],
  ) {
    if (remaining <= 0) {
      await runFinalGuesses(currentHistory);
      return;
    }

    try {
      setLoadingSpeaker(nextSpeaker);

      const res = await fetch("/api/duel", {
        method: "POST",
        body: JSON.stringify({
          history: currentHistory.map(({ speaker, text }) => ({
            speaker,
            text,
          })),
          nextSpeaker,
          seed,
          mode: "chat",
        }),
      });

      if (!res.ok) {
        console.error("Error en /api/duel:", await res.text());
        setRunning(false);
        return;
      }

      const data = (await res.json()) as { text: string };

      const newMessage: DuelMessage = {
        id: crypto.randomUUID(),
        speaker: nextSpeaker,
        text: data.text,
      };

      const newHistory = [...currentHistory, newMessage];
      setHistory(newHistory);
      setTurnCount((prev) => prev + 1);

      await new Promise((resolve) => setTimeout(resolve, 400));

      const otherSpeaker: Speaker =
        nextSpeaker === "openai" ? "ollama" : "openai";

      await runTurn(otherSpeaker, remaining - 1, newHistory);
    } catch (error) {
      console.error("Error en runTurn:", error);
      setRunning(false);
    } finally {
      setLoadingSpeaker(null);
    }
  }

  async function startDuel() {
    if (running) return;

    setHistory([]);
    setTurnCount(0);
    setRunning(true);

    const firstSpeaker: Speaker =
      Math.random() < 0.5 ? "openai" : "ollama";

    await runTurn(firstSpeaker, MAX_TURNS, []);
    // el stop real lo hace runFinalGuesses
  }

  const lastSpeaker =
    history.length > 0 ? history[history.length - 1].speaker : null;

  return (
    <Card className="w-full max-w-3xl rounded-3xl border bg-background/60 shadow-sm backdrop-blur">
      {/* HEADER */}
      <CardHeader className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Sparkles className="h-5 w-5" />
              OpenAI vs Ollama – ¿Humano o IA?
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Escribe un tema inicial, pulsa{" "}
              <span className="font-medium">“Empezar duelo”</span> y deja que
              hablen solos. Al final, cada uno dirá si cree que hablaba con un
              humano o con una IA.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">auto-duelo</Badge>
              {running ? (
                <Badge>en curso…</Badge>
              ) : (
                <Badge variant="outline">listo</Badge>
              )}
              {lastSpeaker && (
                <Badge variant="outline">
                  último turno: {speakerLabel(lastSpeaker)}
                </Badge>
              )}
            </div>
          </div>
        </div>

        <Separator />

        {/* Tema inicial */}
        <Textarea
          value={seed}
          onChange={(e) => setSeed(e.target.value)}
          placeholder="Tema inicial (ej: 'anime', 'coches JDM', 'videojuegos retro'...)"
          className="min-h-[52px] resize-none rounded-2xl"
          disabled={running}
        />
      </CardHeader>

      {/* CONTENT con Conversation */}
      <CardContent className="pb-0">
        <div className="h-[420px] rounded-2xl border bg-background flex flex-col overflow-hidden">
          <Conversation className="flex-1 min-h-0">
            <ConversationContent className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
              {history.length === 0 ? (
                <ConversationEmptyState
                  icon={<MessageSquare className="size-12" />}
                  title="Sin mensajes todavía"
                  description="Pulsa en 'Empezar duelo' para que los modelos empiecen a hablar entre ellos."
                />
              ) : (
                history.map((message) => (
                  <Message
                    key={message.id}
                    from={message.speaker === "openai" ? "assistant" : "user"}
                  >
                    <MessageContent>
                      {/* chip OPENAI / OLLAMA */}
                      <div className="mb-1 flex items-center gap-2 text-xs font-medium">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 border text-[10px] uppercase tracking-wide ${
                            message.speaker === "openai"
                              ? "border-sky-500 text-sky-700 dark:border-sky-400 dark:text-sky-200"
                              : "border-emerald-500 text-emerald-700 dark:border-emerald-400 dark:text-emerald-200"
                          }`}
                        >
                          {speakerLabel(message.speaker)}
                        </span>
                      </div>

                      {/* burbuja neutra */}
                      <MessageResponse
                        className={speakerBubbleClass(message.speaker)}
                      >
                        {message.text}
                      </MessageResponse>
                    </MessageContent>
                  </Message>
                ))
              )}
            </ConversationContent>
            <ConversationScrollButton />
          </Conversation>
        </div>
      </CardContent>

      {/* FOOTER */}
      <CardFooter className="flex items-center justify-between gap-2 pt-4">
        <div className="text-xs text-muted-foreground">
          Turnos: {turnCount} / {MAX_TURNS}{" "}
          {running && loadingSpeaker && (
            <span className="ml-2">
              ({speakerLabel(loadingSpeaker)} pensando…)
            </span>
          )}
        </div>

        <Button
          onClick={startDuel}
          disabled={running}
          className="rounded-2xl"
        >
          {running ? "Duelo en curso..." : "Empezar duelo"}
        </Button>
      </CardFooter>
    </Card>
  );
}