
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ sku: string }>;
};

export async function GET(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { sku } = await params;

    const apiUrl =
      process.env.API_BASE_URL || "http://127.0.0.1:8000";

    const response = await fetch(
      `${apiUrl}/inventory/${encodeURIComponent(sku)}/investigation-notes`,
      { cache: "no-store" }
    );

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch {
    return NextResponse.json(
      {
        sku: "",
        count: 0,
        notes: [],
        error: "Investigation notes are temporarily unavailable.",
      },
      { status: 503 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { sku } = await params;
    const body = await request.json();

    const apiUrl =
      process.env.API_BASE_URL || "http://127.0.0.1:8000";

    const response = await fetch(
      `${apiUrl}/inventory/${encodeURIComponent(sku)}/investigation-notes`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        cache: "no-store",
      }
    );

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch {
    return NextResponse.json(
      {
        error: "Investigation note could not be saved.",
      },
      { status: 503 }
    );
  }
}
