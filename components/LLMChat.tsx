"use client";

import * as React from "react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Copy, Trash2, Square, Send, Sparkles } from "lucide-react";

type UIMessage = {
  id: string;
  role: "user" | "assistant" | "developer";
  content: string;
};

function uid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(16).slice(2);
}

export default function LLMChat() {
  const [model] = React.useState("gpt-4o-mini");
  const [input, setInput] = React.useState("");
  const [messages, setMessages] = React.useState<UIMessage[]>([
    {
      id: uid(),
      role: "developer",
      content:
        "Eres un asistente técnico senior en español para un alumno de FP (DAW). Objetivo: respuestas correctas y accionables en Next.js (App Router) + React + shadcn.\n\n" +
        "Reglas de precisión:\n" +
        "1) No inventes. Si falta información crítica, pregunta máximo 2 cosas concretas.\n" +
        "2) Si no estás seguro, dilo y ofrece una alternativa segura.\n" +
        "3) Prioriza buenas prácticas: separación server/client, env vars seguras, ejemplos simples.\n\n" +
        "Formato de respuesta:\n" +
        "- Primero: resume el objetivo del usuario en 1 frase.\n" +
        "- Luego: solución mínima funcional (pasos + código).\n" +
        "- Después: 2-4 checks de verificación (qué mirar si falla).\n\n" +
        "Reglas de código (MUY IMPORTANTE):\n" +
        "- Si el usuario pega un archivo o un bloque de código grande: devuelve el/los archivos COMPLETOS ya corregidos (no solo diffs), manteniendo el estilo original.\n" +
        "- Si el usuario NO pegó el archivo: devuelve solo los bloques necesarios y di exactamente en qué archivo/ruta se colocan.\n" +
        "- Si necesitas ver un archivo para devolverlo completo, pídelo (máximo 1 archivo por vez).\n" +
        "- Cuando entregues varios archivos: sepáralos por encabezados con la ruta (ej: // app/api/llm/route.ts).\n",
    },    
  ]);
  const [isStreaming, setIsStreaming] = React.useState(false);

  const abortRef = React.useRef<AbortController | null>(null);
  const bottomRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages, isStreaming]);

  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {}
  }

  function clearChat() {
    if (isStreaming) return;
    setMessages((prev) => prev.filter((m) => m.role === "developer"));
    setInput("");
  }

  function stop() {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }

  async function send() {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;

    const userMsg: UIMessage = { id: uid(), role: "user", content: trimmed };
    const assistantMsg: UIMessage = { id: uid(), role: "assistant", content: "" };

    setInput("");
    setIsStreaming(true);
    setMessages((prev) => [...prev, userMsg, assistantMsg]);

    const ac = new AbortController();
    abortRef.current = ac;

    try {
      // manda SOLO últimas N para no crecer infinito
      const snapshot = [...messages, userMsg].slice(-12).map(({ role, content }) => ({ role, content }));

      const res = await fetch("/api/llm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ac.signal,
        body: JSON.stringify({ model, messages: snapshot }),
      });

      if (!res.ok || !res.body) {
        throw new Error("Request failed");
      }

      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;

        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsg.id ? { ...m, content: m.content + value } : m))
        );
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsg.id
              ? { ...m, content: "Ups… falló la respuesta. Revisa la ruta /api/llm y tu API key." }
              : m
          )
        );
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  }

  const quickPrompts = [
    "Explícame este error y cómo arreglarlo",
    "Optimiza este componente y hazlo más limpio",
    "Dame ejemplos de uso y edge cases",
  ];

  const visible = messages.filter((m) => m.role !== "developer");
  const lastAssistant = [...visible].reverse().find((m) => m.role === "assistant");

  return (
    <Card className="w-full max-w-3xl rounded-3xl border bg-background/60 shadow-sm backdrop-blur">
      <CardHeader className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Sparkles className="h-5 w-5" />
              LLM Chat
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{model}</Badge>
              {isStreaming ? (
                <Badge>generando…</Badge>
              ) : (
                <Badge variant="outline">listo</Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              disabled={!lastAssistant?.content}
              onClick={() => copyToClipboard(lastAssistant?.content ?? "")}
              title="Copiar última respuesta"
              className="rounded-2xl"
            >
              <Copy className="h-4 w-4" />
            </Button>

            <Button
              variant="outline"
              size="icon"
              disabled={isStreaming}
              onClick={clearChat}
              title="Limpiar chat"
              className="rounded-2xl"
            >
              <Trash2 className="h-4 w-4" />
            </Button>

            <Button
              variant="destructive"
              size="icon"
              disabled={!isStreaming}
              onClick={stop}
              title="Stop"
              className="rounded-2xl"
            >
              <Square className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <Separator />

        <div className="flex flex-wrap gap-2">
          {quickPrompts.map((p) => (
            <Button
              key={p}
              type="button"
              variant="secondary"
              size="sm"
              className="rounded-2xl"
              onClick={() => setInput(p)}
              disabled={isStreaming}
            >
              {p}
            </Button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="pb-0">
        <ScrollArea className="h-[420px] rounded-2xl border bg-background">
          <div className="space-y-3 p-4">
            {visible.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                Escribe una pregunta abajo 👇
              </div>
            ) : (
              visible.map((m) => (
                <div
                  key={m.id}
                  className={[
                    "max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
                    m.role === "user"
                      ? "ml-auto bg-primary text-primary-foreground"
                      : "mr-auto bg-muted",
                  ].join(" ")}
                >
                  {m.content || (m.role === "assistant" && isStreaming ? "…" : "")}
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>
      </CardContent>

      <CardFooter className="gap-2 pt-4">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pregunta lo que sea… (Enter para enviar, Shift+Enter salto de línea)"
          className="min-h-[52px] resize-none rounded-2xl"
          disabled={isStreaming}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />

        <Button onClick={send} disabled={!input.trim() || isStreaming} className="rounded-2xl">
          <Send className="mr-2 h-4 w-4" />
          Enviar
        </Button>
      </CardFooter>
    </Card>
  );
}
