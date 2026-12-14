import { NextRequest, NextResponse } from "next/server";

const ENDPOINT =
  "https://api.geoapify.com/v1/geocode/autocomplete";

export async function GET(request: NextRequest) {
  const text =
    request.nextUrl.searchParams.get("text")?.trim() ?? "";

  if (text.length < 3) {
    return NextResponse.json({ results: [] });
  }

  const apiKey = process.env.GEOAPIFY_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "Geoapify API key is not configured." },
      { status: 500 }
    );
  }

  try {
    const params = new URLSearchParams({
      text,
      apiKey,
      format: "json",
      filter: "countrycode:us",
      limit: "5",
    });

    const response = await fetch(
      `${ENDPOINT}?${params.toString()}`,
      { cache: "no-store" }
    );

    if (!response.ok) {
      console.error("Geoapify request failed:", response.status);

      return NextResponse.json(
        { error: "Address provider request failed." },
        { status: 502 }
      );
    }

    const data = await response.json();

    const results = (data.results ?? []).map(
      (result: {
        formatted: string;
        lat?: number;
        lon?: number;
      }) => ({
        formatted: result.formatted,
        lat: result.lat,
        lon: result.lon,
      })
    );

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json(
      { error: "Unable to retrieve address suggestions." },
      { status: 500 }
    );
  }
}