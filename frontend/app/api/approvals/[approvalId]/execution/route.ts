
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{
    approvalId: string;
  }>;
};

export async function GET(
  request: Request,
  context: RouteContext
) {
  try {
    const { approvalId } = await context.params;

    const apiUrl =
      process.env.API_BASE_URL || "http://127.0.0.1:8000";

    const response = await fetch(
      `${apiUrl}/approvals/${encodeURIComponent(approvalId)}/execution`,
      {
        method: "GET",
        cache: "no-store",
      }
    );

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to retrieve execution status." },
      { status: 503 }
    );
  }
}
