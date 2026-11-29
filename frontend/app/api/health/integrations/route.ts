
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const apiUrl =
      process.env.API_BASE_URL || "http://127.0.0.1:8000";

    const response = await fetch(
      `${apiUrl}/health/integrations`,
      {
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
        status: "unhealthy",
        services: [
          { service: "online-store", status: "unavailable" },
          { service: "erp", status: "unavailable" },
        ],
      },
      { status: 503 }
    );
  }
}
