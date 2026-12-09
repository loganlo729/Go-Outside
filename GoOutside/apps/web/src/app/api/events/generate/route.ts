import OpenAI from "openai";
import { z } from "zod";
import { zodTextFormat } from "openai/helpers/zod";
import { NextRequest, NextResponse } from "next/server";
import {
  db,
  identity,
  bodyObject,
  jsonError,
  failSafe,
} from "../../../../lib/api-server";

const EventSchema = z.object({
  eventTitle: z.string(),
  eventDescription: z.string(),
  eventLocation: z.string().nullable(),
  eventStartTime: z.string().nullable(),
  eventEndTime: z.string().nullable(),
  eventCost: z.number().nullable(),
  categoryName: z.string().nullable(),
});

export async function POST(req: NextRequest) {
  return failSafe(async () => {
    const userID = await identity(req);

    if (!userID) {
      return jsonError("Unauthorized", 401);
    }

    const client = await db(req);

    // Retrieve subscription permissions
    const { data: subscription, error } = await client
      .from("UserPackage")
      .select("Package(aiAssistedCreation)")
      .eq("userID", userID)
      .eq("active", true)
      .maybeSingle();

    if (error) {
      return jsonError("Unable to verify subscription.", 500);
    }

    const packageData = Array.isArray(subscription?.Package)
      ? subscription.Package[0]
      : subscription?.Package;

    if (!packageData?.aiAssistedCreation) {
      return jsonError(
        "AI event creation requires Pro or Business.",
        403
      );
    }

    // Validate user input
    const input = await bodyObject(req);
    const description = input?.description;

    if (
      typeof description !== "string" ||
      !description.trim() ||
      description.length > 2000
    ) {
      return jsonError("Invalid event description.", 400);
    }

    const openai = new OpenAI();

    // Ensure timezone is consistent and valid, defaulting to UTC if not provided or invalid

    const timezone =
      typeof input?.timezone === "string"
        ? input.timezone
        : "UTC";

    const currentDate = new Date().toISOString();

    // Generate structured event data

    const response = await openai.responses.parse({
      model: process.env.OPENAI_MODEL!,
      instructions: `
        Convert the user's description into an event listing.

        Current timestamp: ${currentDate}
        User timezone: ${timezone}

        Generate a professional title and description.

        Interpret relative dates using the user's local timezone.

        Return eventStartTime and eventEndTime in local datetime
        format: YYYY-MM-DDTHH:mm:ss.

        Do NOT append Z or a timezone offset.
        Do NOT convert times to UTC.

        Preserve the exact local time requested by the user.
        For example, 10 PM must be returned as 22:00:00.

        Assume the same start and end date unless otherwise specified.

        Do not invent missing information.
        Return null for missing or ambiguous values.
      `,
      input: description,
      max_output_tokens: 1500,
      text: {
        format: zodTextFormat(EventSchema, "event"),
      },
    });

    if (!response.output_parsed) {
      return jsonError("Unable to generate event.", 502);
    }

    return NextResponse.json(response.output_parsed);
  });
}