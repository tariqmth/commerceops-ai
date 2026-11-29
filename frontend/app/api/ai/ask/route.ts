
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();

    if (
      typeof body !== "object" ||
      body === null ||
      !("question" in body) ||
      typeof body.question !== "string" ||
      !body.question.trim()
    ) {
      return NextResponse.json(
        { error: "A valid question is required." },
        { status: 400 }
      );
    }

    const apiUrl =
      process.env.API_BASE_URL || "http://127.0.0.1:8000";

    const response = await fetch(`${apiUrl}/ai/ask`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        question: body.question.trim(),
      }),
      cache: "no-store",
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        {
          error: data.detail || "The AI service returned an error.",
        },
        { status: response.status }
      );
    }

    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Unable to connect to the CommerceOps AI backend." },
      { status: 502 }
    );
  }
}
