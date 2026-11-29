
"use client";

import { FormEvent, useEffect, useState } from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

type Props = {
  initialQuestion?: string;
  onQuestionUsed?: () => void;
};

export default function AIChat({
  initialQuestion = "",
  onQuestionUsed,
}: Props) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialQuestion) {
      setQuestion(initialQuestion);
      onQuestionUsed?.();
    }
  }, [initialQuestion, onQuestionUsed]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const submittedQuestion = question.trim();

    if (!submittedQuestion || loading) {
      return;
    }

    setError("");
    setQuestion("");
    setLoading(true);

    setMessages((previous) => [
      ...previous,
      {
        role: "user",
        content: submittedQuestion,
      },
    ]);

    try {
      const response = await fetch("/api/ai/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: submittedQuestion,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "The AI assistant could not answer."
        );
      }

      if (typeof data.answer !== "string") {
        throw new Error("Unexpected response from AI service.");
      }

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content: data.answer,
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mb-8 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-xl">
            ✦
          </div>

          <div>
            <h3 className="font-semibold">
              CommerceOps AI Assistant
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              Ask questions about inventory and retail operations
            </p>
          </div>
        </div>
      </div>

      <div className="max-h-[420px] min-h-[180px] space-y-4 overflow-y-auto bg-slate-50 p-5">
        {messages.length === 0 && (
          <div className="py-8 text-center">
            <p className="font-medium text-slate-700">
              How can I help with your retail operations?
            </p>

            <p className="mt-2 text-sm text-slate-500">
              Ask about inventory discrepancies, integrations or runbooks.
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {[
                "Why is SKU-101 inventory out of sync?",
                "How should I investigate an inventory mismatch?",
                "What should I check if an integration fails?",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setQuestion(suggestion)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 hover:border-blue-400 hover:text-blue-700"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex ${
              message.role === "user"
                ? "justify-end"
                : "justify-start"
            }`}
          >
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-xl px-4 py-3 text-sm leading-6 ${
                message.role === "user"
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              {message.content}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">
              AI is analysing your question...
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mx-5 mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex gap-3 border-t border-slate-200 p-4"
      >
        <input
          type="text"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask CommerceOps AI a question..."
          disabled={loading}
          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />

        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Thinking..." : "Ask AI"}
        </button>
      </form>

      <p className="px-5 pb-4 text-xs text-slate-400">
        Answers are generated by your existing CommerceOps AI backend.
      </p>
    </section>
  );
}
