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

export async function POST(req: NextRequest) {
  return failSafe(async () => {
    const userID = await identity(req);

    if (!userID) {
      return jsonError("Unauthorized", 401);
    }

    const client = await db(req);

    // --------------------------------------------------
    // Retrieve Subscription Permissions
    // --------------------------------------------------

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

    // --------------------------------------------------
    // Validate User Input
    // --------------------------------------------------

    const input = await bodyObject(req);
    const description = input?.description;

    if (
      typeof description !== "string" ||
      !description.trim() ||
      description.length > 2000
    ) {
      return jsonError("Invalid event description.", 400);
    }

    // --------------------------------------------------
    // Retrieve Existing Event Categories
    // --------------------------------------------------

    const {
      data: categories,
      error: categoryError,
    } = await client
      .from("Category")
      .select("categoryID, categoryName")
      .order("categoryName", { ascending: true });

    if (categoryError) {
      return jsonError(
        "Unable to retrieve event categories.",
        500
      );
    }

    if (!categories || categories.length === 0) {
      return jsonError(
        "No event categories are available.",
        500
      );
    }

    // --------------------------------------------------
    // Build Allowed Category IDs
    // --------------------------------------------------

    const categoryIDs = categories.map(
      (category) => category.categoryID
    );

    const allowedCategoryIDs = categoryIDs as [
      string,
      ...string[]
    ];

    const categoryList = categories
      .map(
        (category) =>
          `- ${category.categoryName}: ${category.categoryID}`
      )
      .join("\n");

    // --------------------------------------------------
    // Structured Event Schema
    // --------------------------------------------------

    const EventSchema = z.object({
      eventTitle: z.string(),
      eventDescription: z.string(),
      eventLocation: z.string().nullable(),
      eventStartTime: z.string().nullable(),
      eventEndTime: z.string().nullable(),
      eventCost: z.number().nullable(),

      // Must be exactly one existing category ID.
      categoryID: z.enum(allowedCategoryIDs),
    });

    // --------------------------------------------------
    // Validate Timezone
    // --------------------------------------------------

    let timezone =
      typeof input?.timezone === "string"
        ? input.timezone
        : "UTC";

    try {
      new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
      });
    } catch {
      timezone = "UTC";
    }

    const currentDate = new Date().toISOString();

    const openai = new OpenAI();

    // --------------------------------------------------
    // Generate Structured Event Data
    // --------------------------------------------------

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
        Return null for missing or ambiguous nullable event fields.

        CATEGORY SELECTION:

        The following are the only available event categories.
        Each category is listed with its corresponding database ID.

        ${categoryList}

        You MUST select exactly one of these existing categories.

        Select the category that best matches the event's
        primary purpose, activities, and intended audience.

        If multiple categories are appropriate, select the
        single most relevant category.

        If no category is a perfect match, select the closest
        available category.

        Return the selected category's exact database ID
        in the categoryID field.

        Never invent a category name or category ID.
        Never return multiple categories.
        Never return null or an empty categoryID.

        Category selection is mandatory, even when the
        event description is ambiguous.
      `,

      input: description.trim(),

      max_output_tokens: 1500,

      text: {
        format: zodTextFormat(EventSchema, "event"),
      },
    });

    // --------------------------------------------------
    // Validate Generated Event
    // --------------------------------------------------

    if (!response.output_parsed) {
      return jsonError("Unable to generate event.", 502);
    }

    const generatedEvent = response.output_parsed;

    // --------------------------------------------------
    // Verify Selected Category
    // --------------------------------------------------

    const selectedCategory = categories.find(
      (category) =>
        category.categoryID === generatedEvent.categoryID
    );

    if (!selectedCategory) {
      return jsonError(
        "AI returned an invalid event category.",
        502
      );
    }

    // --------------------------------------------------
    // Return Generated Event
    // --------------------------------------------------

    return NextResponse.json({
      ...generatedEvent,

      categoryID: selectedCategory.categoryID,
      categoryName: selectedCategory.categoryName,
    });
  });
}