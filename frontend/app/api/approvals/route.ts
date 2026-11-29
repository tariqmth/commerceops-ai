
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  try {
    const apiUrl =
      process.env.API_BASE_URL || "http://127.0.0.1:8000";

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const query = status
      ? `?status=${encodeURIComponent(status)}`
      : "";

    const response = await fetch(
      `${apiUrl}/approvals${query}`,
      { cache: "no-store" }
    );

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to retrieve approvals." },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const apiUrl =
      process.env.API_BASE_URL || "http://127.0.0.1:8000";

    const response = await fetch(`${apiUrl}/approvals`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to create approval request." },
      { status: 503 }
    );
  }
}
