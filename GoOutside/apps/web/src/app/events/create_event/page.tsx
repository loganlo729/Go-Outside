"use client";
// React hooks
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
// React types
import type { ChangeEvent } from "react";
// Navigation
import Link from "next/link";
import {
  useRouter,
  useSearchParams,
} from "next/navigation";
// Event services
import {
  createEvent,
  updateEvent,
  eventClient,
  getEventByID,
  getEventCategories,
  EVENT_IMAGE_ACCEPT,
  validateEventImage,
} from "../../../services/events";
// Category type
import type {
  CategoryRecord,
} from "../../../types/event";
// Component styles
import styles from "./CreateEvent.module.css";
// Address autocomplete
import AddressAutocomplete from "../../../components/events/AddressAutocomplete";
// Shared state and city picker
import LocationPicker from "../../../components/common/LocationPicker";
// Image cropper
import ImageCropper from "../../../components/common/ImageCropper";
// --------------------------------------------------
// Types
// --------------------------------------------------
type EventDateTime = {
  date: string;
  hour: string;
  minute: string;
  period: "AM" | "PM";
};
type DateTimeInputProps = {
  label: string;
  value: EventDateTime;
  onChange: (value: EventDateTime) => void;
};
// --------------------------------------------------
// Form Limits
// --------------------------------------------------
const MAX_TITLE_LENGTH = 150;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_EVENT_COST = 9999.99;
// --------------------------------------------------
// Date and Time Options
// --------------------------------------------------
const emptyDateTime = (): EventDateTime => ({
  date: "",
  hour: "12",
  minute: "00",
  period: "PM",
});
const hours = Array.from(
  { length: 12 },
  (_, index) => String(index + 1)
);
const minutes = Array.from(
  { length: 60 },
  (_, index) => String(index).padStart(2, "0")
);
// --------------------------------------------------
// Get Today's Local Date
// --------------------------------------------------
function getTodayLocal(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(
    now.getMonth() + 1
  ).padStart(2, "0");
  const day = String(
    now.getDate()
  ).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
// --------------------------------------------------
// Convert Local Date/Time to ISO
// --------------------------------------------------
function toISOString(
  value: EventDateTime
): string | null {
  if (!value.date) {
    return null;
  }
  let hour = Number(value.hour);
  if (value.period === "PM" && hour !== 12) {
    hour += 12;
  }
  if (value.period === "AM" && hour === 12) {
    hour = 0;
  }
  const [year, month, day] = value.date
    .split("-")
    .map(Number);
  const date = new Date(
    year,
    month - 1,
    day,
    hour,
    Number(value.minute),
    0
  );
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== Number(value.minute)
  ) {
    return null;
  }
  return date.toISOString();
}
// --------------------------------------------------
// Convert ISO Date/Time to Form Values
// --------------------------------------------------
function fromISOString(
  iso: string | null
): EventDateTime {
  if (!iso) {
    return emptyDateTime();
  }
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) {
    return emptyDateTime();
  }
  const year = value.getFullYear();
  const month = String(
    value.getMonth() + 1
  ).padStart(2, "0");
  const day = String(
    value.getDate()
  ).padStart(2, "0");
  const hour24 = value.getHours();
  return {
    date: `${year}-${month}-${day}`,
    hour: String((hour24 % 12) || 12),
    minute: String(
      value.getMinutes()
    ).padStart(2, "0"),
    period: hour24 >= 12 ? "PM" : "AM",
  };
}
// --------------------------------------------------
// Date Field
// --------------------------------------------------
function EventDateField({
  label,
  value,
  onChange,
  minDate,
}: DateTimeInputProps & {
  minDate: string;
}) {
  return (
    <div className={styles.field}>
      <label className={styles.label}>
        {label}
        <input
          type="date"
          aria-label={label}
          className={styles.dateInput}
          value={value.date}
          min={minDate}
          onChange={(event) =>
            onChange({
              ...value,
              date: event.target.value,
            })
          }
        />
      </label>
    </div>
  );
}
// --------------------------------------------------
// Time Field
// --------------------------------------------------
function EventTimeField({
  label,
  value,
  onChange,
}: DateTimeInputProps) {
  return (
    <div className={styles.field}>
      <label className={styles.label}>
        {label}
      </label>
      <div className={styles.timeRow}>
        {/* Hour */}
        <select
          aria-label={`${label} hour`}
          className={styles.select}
          value={value.hour}
          onChange={(event) =>
            onChange({
              ...value,
              hour: event.target.value,
            })
          }
        >
          {hours.map((hour) => (
            <option key={hour} value={hour}>
              {hour}
            </option>
          ))}
        </select>
        <span className={styles.timeSeparator}>
          :
        </span>
        {/* Minute */}
        <select
          aria-label={`${label} minute`}
          className={styles.select}
          value={value.minute}
          onChange={(event) =>
            onChange({
              ...value,
              minute: event.target.value,
            })
          }
        >
          {minutes.map((minute) => (
            <option key={minute} value={minute}>
              {minute}
            </option>
          ))}
        </select>
        {/* AM / PM */}
        <select
          aria-label={`${label} AM or PM`}
          className={styles.select}
          value={value.period}
          onChange={(event) =>
            onChange({
              ...value,
              period: event.target.value as
                | "AM"
                | "PM",
            })
          }
        >
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
      </div>
    </div>
  );
}
// --------------------------------------------------
// Create / Edit Event Page
// --------------------------------------------------
export default function CreateEventPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Which Dashboard page the user came from, to return to after saving or canceling
  const from =
  searchParams.get("from") === "all_events"
    ? "all_events"
    : "my_events";
  // --------------------------------------------------
  // Create / Edit Mode
  // --------------------------------------------------
  const editEventID = searchParams.get("edit");
  const isEditMode = Boolean(editEventID);
  const eventDetailsHref = editEventID
  ? `/events/${encodeURIComponent(editEventID)}?from=${from}`
  : "/events/my_events";
  // --------------------------------------------------
  // Event Fields
  // --------------------------------------------------
  const [title, setTitle] = useState("");
  const [categoryID, setCategoryID] = useState("");
  const [description, setDescription] = useState("");
  const [startTime, setStartTime] =
    useState<EventDateTime>(emptyDateTime);
  const [endTime, setEndTime] =
    useState<EventDateTime>(emptyDateTime);
  const [location, setLocation] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [locationId, setLocationId] = useState<number | null>(null);
  const [locationName, setLocationName] = useState("");
  // Apply the profile default only once per new-event form.
  const profileAreaInitializedFor = useRef<string | null>(null);
  const [cost, setCost] = useState("0");
  const [isFeatured, setIsFeatured] =
    useState(false);
  const [originalFeatured, setOriginalFeatured] = useState(false);
  const [draftCreatedDate, setDraftCreatedDate] = useState<string | null>(null);
  // --------------------------------------------------
  // Automatically Populate End Date
  // --------------------------------------------------
  function handleStartDateChange(
    value: EventDateTime
  ) {
    setStartTime(value);
    // Match the end date to the selected start date.
    // Users can change the end date independently.
    setEndTime((previous) => ({
      ...previous,
      date: value.date,
    }));
  }
  // --------------------------------------------------
  // Photo State
  // --------------------------------------------------
  // Final cropped photo for a new upload.
  const [photo, setPhoto] = useState<File | null>(
    null
  );
  // Original local image for recropping.
  const [originalPhoto, setOriginalPhoto] =
    useState<File | null>(null);
  // Image currently being cropped.
  const [photoToCrop, setPhotoToCrop] =
    useState<File | null>(null);
  // Existing image stored in Supabase.
  const [existingImageURL, setExistingImageURL] =
    useState<string | null>(null);
  // Whether the existing image should be removed.
  const [
    removeExistingImage,
    setRemoveExistingImage,
  ] = useState(false);
  const [photoPreview, setPhotoPreview] =
    useState<string | null>(null);
  const photoInputRef =
    useRef<HTMLInputElement>(null);
  // --------------------------------------------------
  // Generate Photo Preview
  // --------------------------------------------------
  useEffect(() => {
    if (!photo) {
      setPhotoPreview(null);
      return;
    }
    const previewURL = URL.createObjectURL(photo);
    setPhotoPreview(previewURL);
    return () => {
      URL.revokeObjectURL(previewURL);
    };
  }, [photo]);
  // --------------------------------------------------
  // Displayed Photo
  // --------------------------------------------------
  const displayedPhotoURL =
    photoPreview ??
    (removeExistingImage
      ? null
      : existingImageURL);
  const hasEventPhoto = Boolean(
    photo || displayedPhotoURL
  );
  // --------------------------------------------------
  // Select Photo
  // --------------------------------------------------
  function handlePhotoChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const validationError =
      validateEventImage(file);
    if (validationError) {
      setError(validationError);
      event.target.value = "";
      return;
    }
    setError("");
    // Open cropper without changing accepted photo.
    setPhotoToCrop(file);
  }
  // --------------------------------------------------
  // Apply Cropped Photo
  // --------------------------------------------------
  function handleApplyCrop(croppedFile: File) {
    if (!photoToCrop) {
      return;
    }
    const validationError =
      validateEventImage(croppedFile);
    if (validationError) {
      setError(validationError);
      return;
    }
    setPhoto(croppedFile);
    setOriginalPhoto(photoToCrop);
    setPhotoToCrop(null);
    // The new photo replaces any pending removal.
    setRemoveExistingImage(false);
    setError("");
  }
  // --------------------------------------------------
  // Reopen Image Cropper
  // --------------------------------------------------
  function handleRecropPhoto() {
    if (!originalPhoto || saving) {
      return;
    }
    setError("");
    setPhotoToCrop(originalPhoto);
  }
  // --------------------------------------------------
  // Cancel Cropping
  // --------------------------------------------------
  function handleCancelCrop() {
    setPhotoToCrop(null);
    if (photoInputRef.current) {
      photoInputRef.current.value = "";
    }
  }
  // --------------------------------------------------
  // Remove Photo
  // --------------------------------------------------
  function handleRemovePhoto() {
    if (saving) {
      return;
    }
    setPhoto(null);
    setOriginalPhoto(null);
    setPhotoPreview(null);
    setPhotoToCrop(null);
    if (isEditMode) {
      setRemoveExistingImage(true);
    }
    if (photoInputRef.current) {
      photoInputRef.current.value = "";
    }
  }
  // --------------------------------------------------
  // UI State
  // --------------------------------------------------
  const [categories, setCategories] =
    useState<CategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [categoryError, setCategoryError] =
    useState("");
  const [signedIn, setSignedIn] = useState(false);
  // --------------------------------------------------
  // Event Usage State
  // --------------------------------------------------
  type MonthlyEventUsage = {
    packageName: string;
    used: number;
    limit: number;
    featuredUsed: number;
    featuredLimit: number;
    aiAssistedCreation: boolean;
  };
  const [eventUsage, setEventUsage] =
    useState<MonthlyEventUsage | null>(null);
  const [usageError, setUsageError] = useState("");
  const [refreshingUsage, setRefreshingUsage] = useState(false);
  const limitReached =
    eventUsage !== null &&
    eventUsage.used >= eventUsage.limit;
  const now = new Date();
  const allowanceResetDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
  ).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  const publishBlockedReason = saving
    ? "Please wait while your event is being saved."
    : photoToCrop
      ? "Finish or cancel cropping your photo before publishing."
      : refreshingUsage
        ? "Checking your monthly publishing allowance..."
        : !eventUsage
          ? "Your publishing allowance could not be verified. Retry the check or save your event as a draft."
          : limitReached
            ? `Your ${eventUsage.packageName} plan has used ${eventUsage.used} of ${eventUsage.limit} event posts. Save a draft, cancel an eligible published event, upgrade your plan, or wait until ${allowanceResetDate} (UTC).`
            : "";
  const publishButtonLabel = saving
    ? "Saving..."
    : photoToCrop
      ? "Finish Photo Crop"
      : refreshingUsage
        ? "Checking Allowance..."
        : !eventUsage
          ? "Publishing Unavailable"
          : limitReached
            ? "Monthly Limit Reached"
            : "Publish Event";
  const nowForFeatured = new Date();
  const featuredMonthStart = Date.UTC(nowForFeatured.getUTCFullYear(), nowForFeatured.getUTCMonth(), 1);
  const featuredNextMonth = Date.UTC(nowForFeatured.getUTCFullYear(), nowForFeatured.getUTCMonth() + 1, 1);
  const draftInCurrentMonth = !isEditMode || (draftCreatedDate !== null &&
    Date.parse(draftCreatedDate) >= featuredMonthStart && Date.parse(draftCreatedDate) < featuredNextMonth);
  const canFeature = originalFeatured || (draftInCurrentMonth && eventUsage !== null && eventUsage.featuredUsed < eventUsage.featuredLimit);
  const featuredMessage = originalFeatured ? "This draft already has featured status."
    : !draftInCurrentMonth ? "Only drafts created this month can be newly featured."
    : !eventUsage ? "Unable to verify featured allowance."
    : !canFeature ? "Monthly featured post limit reached."
    : `${Math.max(0, eventUsage.featuredLimit - eventUsage.featuredUsed)} featured posts remaining`;
  // Tracks whether a requested draft was loaded.
  const [editLoaded, setEditLoaded] =
    useState(false);
  const loadEventUsage = useCallback(async (userID: string) => {
    const client = eventClient();
    // Retrieve the active subscription.
    const { data: subscription, error: subscriptionError } =
      await client
        .from("UserPackage")
        .select(`
          packageID,
          Package (
            packageName,
            eventMonthPostCount,
            featuredPosts,
            aiAssistedCreation
          )
        `)
        .eq("userID", userID)
        .eq("active", true)
        .single();
    if (subscriptionError) throw new Error(subscriptionError.message);
    const packageData = Array.isArray(subscription.Package)
      ? subscription.Package[0]
      : subscription.Package;
    if (!packageData) {
      throw new Error("Unable to find your active package.");
    }
    // Match the UTC calendar month used by the database trigger.
    const now = new Date();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    );
    const nextMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
    );
    const monthlyEvents = () => client
      .from("Event")
      .select("eventID", { count: "exact", head: true })
      .eq("userID", userID)
      .gte("createdDate", monthStart.toISOString())
      .lt("createdDate", nextMonth.toISOString());
    // Use the same publishing count as the database enforcement trigger.
    // Drafts and cancelled events are excluded; featured quota rules are unchanged.
    const [events, featuredEvents] = await Promise.all([
      client.rpc("get_monthly_published_event_count"),
      monthlyEvents().eq("isFeatured", true),
    ]);
    if (events.error) throw new Error(events.error.message);
    if (featuredEvents.error) throw new Error(featuredEvents.error.message);
    if (events.data === null || featuredEvents.count === null) {
      throw new Error("Unable to verify event allowance.");
    }
    const publishedCount = Number(events.data);
    if (!Number.isSafeInteger(publishedCount) || publishedCount < 0) {
      throw new Error("Invalid event allowance returned by the server.");
    }

    setEventUsage({
      packageName: packageData.packageName,
      used: publishedCount,
      featuredUsed: featuredEvents.count,
      featuredLimit: packageData.featuredPosts ?? 0,
      limit: packageData.eventMonthPostCount,
      aiAssistedCreation: packageData.aiAssistedCreation === true
    });
  }, []);

  // Refresh only the allowance, without resetting any form fields.
  async function refreshEventUsage() {
    if (refreshingUsage || saving) return;
    setRefreshingUsage(true);
    setUsageError("");
    try {
      const { data: { user }, error: authError } =
        await eventClient().auth.getUser();
      if (authError) throw new Error(authError.message);
      if (!user) throw new Error("Please log in again.");
      await loadEventUsage(user.id);
    } catch (err) {
      setEventUsage(null);
      setUsageError(err instanceof Error ? err.message : "Unable to verify your event allowance.");
    } finally {
      setRefreshingUsage(false);
    }
  }
  // --------------------------------------------------
  // AI Event Creation State
  // --------------------------------------------------
  const [aiDescription, setAiDescription] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState("");
  const [showAI, setShowAI] = useState(false);

  const canUseAI = eventUsage?.aiAssistedCreation === true;
  // --------------------------------------------------
  // Load User, Categories, and Existing Draft
  // --------------------------------------------------
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setCategoryError("");
    setEditLoaded(false);
    setOriginalFeatured(false);
    setDraftCreatedDate(null);
    try {
      const client = eventClient();
      const {
        data: { user },
        error: authError,
      } = await client.auth.getUser();
      if (authError) {
        throw authError;
      }
      // Featured allowance is also relevant when editing existing drafts.
      // --------------------------------------------------
      setSignedIn(!!user);
      if (!user) {
        setCategories([]);
        setEventUsage(null);
        return;
      }
      // Default new events to the user's saved profile area.
      // Do not overwrite draft locations or manual selections on form retries.
      if (editEventID) {
        profileAreaInitializedFor.current = null;
      } else if (profileAreaInitializedFor.current !== user.id) {
        profileAreaInitializedFor.current = user.id;
        setStateCode("");
        setLocationId(null);
        setLocationName("");

        try {
          const { data: profile, error: profileError } = await client
            .from("Profile")
            .select("locationID, stateCode")
            .eq("userID", user.id)
            .maybeSingle();

          if (profileError) throw profileError;

          // A profile may have a state without a selected city.
          setStateCode(profile?.stateCode ?? "");

          if (profile?.locationID != null) {
            const { data: profileLocation, error: locationError } = await client
              .from("Location")
              .select("id, locationName, stateCode")
              .eq("id", profile.locationID)
              .maybeSingle();

            if (locationError) throw locationError;

            if (profileLocation) {
              setLocationId(profileLocation.id);
              setLocationName(profileLocation.locationName);
              setStateCode(profileLocation.stateCode);
            }
          }
        } catch (profileError) {
          // Profile autofill is optional; manual location selection still works.
          console.warn("Unable to prefill event area from profile:", profileError);
        }
      }
      setUsageError("");
      try {
        await loadEventUsage(user.id);
      } catch (usageLoadError) {
        setEventUsage(null);
        setUsageError(
          usageLoadError instanceof Error
            ? usageLoadError.message
            : "Unable to load your event allowance."
        );
      }
      // --------------------------------------------------
      // Load Categories
      // --------------------------------------------------
      try {
        const result = await getEventCategories();
        setCategories(result);
      } catch (categoryLoadError) {
        setCategoryError(
          categoryLoadError instanceof Error
            ? categoryLoadError.message
            : "Unable to load categories."
        );
      }
      // --------------------------------------------------
      // Load Existing Draft
      // --------------------------------------------------
      if (editEventID) {
        const existingEvent = await getEventByID(
          editEventID
        );
        if (!existingEvent) {
          throw new Error("Event not found.");
        }
        if (existingEvent.userID !== user.id) {
          throw new Error(
            "You do not have permission to edit this event."
          );
        }
        if (existingEvent.status !== "drafted") {
          throw new Error(
            "Only draft events can be edited."
          );
        }
        // --------------------------------------------------
        // Prepopulate Fields
        // --------------------------------------------------
        setTitle(
          existingEvent.eventTitle ?? ""
        );
        setCategoryID(
          existingEvent.categoryID ?? ""
        );
        setDescription(
          existingEvent.eventDescription ?? ""
        );
        setStartTime(
          fromISOString(
            existingEvent.eventStartTime
          )
        );
        setEndTime(
          fromISOString(
            existingEvent.eventEndTime
          )
        );
        setLocation(
          existingEvent.eventLocation ?? ""
        );
        // Restore the selected city and state for an existing draft.
        if (existingEvent.locationId != null) {
          const { data: selectedLocation, error: locationError } = await client
            .from("Location")
            .select("id, locationName, stateCode")
            .eq("id", existingEvent.locationId)
            .single();

          if (locationError || !selectedLocation) {
            throw new Error(locationError?.message || "Unable to load the event city.");
          }

          setLocationId(selectedLocation.id);
          setLocationName(selectedLocation.locationName);
          setStateCode(selectedLocation.stateCode);
        } else {
          setLocationId(null);
          setLocationName("");
          setStateCode("");
        }
        setCost(
          String(existingEvent.eventCost ?? 0)
        );
        setIsFeatured(Boolean(existingEvent.isFeatured));
        setOriginalFeatured(Boolean(existingEvent.isFeatured));
        setDraftCreatedDate(existingEvent.createdDate ?? null);
        // --------------------------------------------------
        // Prepopulate Existing Image
        // --------------------------------------------------
        setExistingImageURL(
          existingEvent.eventImageURL ?? null
        );
        setRemoveExistingImage(false);
        setPhoto(null);
        setOriginalPhoto(null);
        setPhotoToCrop(null);
        setEditLoaded(true);
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to initialize the event form."
      );
    } finally {
      setLoading(false);
    }
  }, [editEventID, loadEventUsage]);
  // --------------------------------------------------
  // Initialize Form
  // --------------------------------------------------
  useEffect(() => {
    void load();
  }, [load]);
  // --------------------------------------------------
  // Save Draft, Publish, or Update
  // --------------------------------------------------
  async function handleGenerateEvent() {
    if (!canUseAI || aiGenerating || saving) return;

    setAiError("");

    if (!aiDescription.trim()) {
      setAiError("Please enter an event description.");
      return;
    }

    setAiGenerating(true);

    try {
      const { data: { session } } =
        await eventClient().auth.getSession();

      if (!session) {
        throw new Error("You must be logged in.");
      }

      const response = await fetch("/api/events/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          description: aiDescription.trim(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to generate event.");
      }

      // The API selects a mandatory category ID from Supabase.
      // Refresh the dropdown in case categories changed since loading.
      const currentCategories = await getEventCategories();
      setCategories(currentCategories);

      const generatedCategory = currentCategories.find(
        (category) => category.categoryID === data.categoryID
      );

      if (!generatedCategory) {
        throw new Error(
          "The generated category is no longer available. Please generate the event again."
        );
      }

      setCategoryID(generatedCategory.categoryID);
      setCategoryError("");

      setTitle(data.eventTitle);
      setDescription(data.eventDescription);
      setLocation(data.eventLocation ?? "");
      // AI currently returns an address, not a verified Location ID.
      // Clear the previous area so it cannot be accidentally reused.
      setStateCode("");
      setLocationId(null);
      setLocationName("");
      setCost(data.eventCost?.toString() ?? "");
      
      // Populate start date and time
      if (data.eventStartTime) {
        setStartTime(
          fromISOString(data.eventStartTime.replace(/Z$|[+-]\d{2}:\d{2}$/, ""))
        );
      }

      if (data.eventEndTime) {
        setEndTime(
          fromISOString(data.eventEndTime.replace(/Z$|[+-]\d{2}:\d{2}$/, ""))
        );
      }

      setShowAI(false);

    } catch (error) {
      setAiError(
        error instanceof Error
          ? error.message
          : "Unable to generate event."
      );
    } finally {
      setAiGenerating(false);
    }
  }
  async function handleSave(
    action: "drafted" | "publicActive"
  ) {
    if (
      saving ||
      loading ||
      photoToCrop ||
      (isEditMode && !editLoaded)
    ) {
      return;
    }
    setError("");

    if (action === "publicActive") {
      if (refreshingUsage) {
        setError("Please wait while your publishing allowance is checked.");
        return;
      }
      if (!eventUsage) {
        setError("Unable to verify your publishing allowance. You can still save a draft.");
        return;
      }

      if (limitReached) {
        setError(
          `You have reached your monthly limit of ${eventUsage.limit} published events. ` +
          `Save your event as a draft, upgrade your package, or wait until next month.`
        );
        return;
      }
    }

    if (isFeatured && !canFeature) {
      setError(featuredMessage);
      return;
    }
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    const cleanLocation = location.trim();
    const startISO = toISOString(startTime);
    const endISO = toISOString(endTime);
    const costText =
      cost.trim() === ""
        ? "0"
        : cost.trim();
    const parsedCost = Number(costText);
    // --------------------------------------------------
    // Cost Validation
    // --------------------------------------------------
    if (
      !Number.isFinite(parsedCost) ||
      parsedCost < 0 ||
      parsedCost > MAX_EVENT_COST ||
      !/^\d+(\.\d{1,2})?$/.test(costText)
    ) {
      setError(
        "Event cost must be between $0 and $9,999.99, with a maximum of two decimal places."
      );
      return;
    }
    // --------------------------------------------------
    // Title and Description Validation
    // --------------------------------------------------
    if (cleanTitle.length > MAX_TITLE_LENGTH) {
      setError(
        `Event title cannot exceed ${MAX_TITLE_LENGTH} characters.`
      );
      return;
    }
    if (
      description.length >
      MAX_DESCRIPTION_LENGTH
    ) {
      setError(
        `Event description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters.`
      );
      return;
    }
    // --------------------------------------------------
    // Date Validation
    // --------------------------------------------------
    const today = getTodayLocal();
    if (
      (startTime.date &&
        startTime.date < today) ||
      (endTime.date &&
        endTime.date < today)
    ) {
      setError(
        "Event dates cannot be in the past."
      );
      return;
    }
    if (
      startTime.date &&
      endTime.date &&
      endTime.date < startTime.date
    ) {
      setError(
        "The end date cannot be earlier than the start date."
      );
      return;
    }
    if (
      (startTime.date && !startISO) ||
      (endTime.date && !endISO)
    ) {
      setError(
        "Please enter valid event dates and times."
      );
      return;
    }
    if (
      startISO &&
      endISO &&
      new Date(endISO) <= new Date(startISO)
    ) {
      setError(
        "The event must end after its start time."
      );
      return;
    }
    // --------------------------------------------------
    // Photo Validation
    // --------------------------------------------------
    if (photo) {
      const photoError =
        validateEventImage(photo);
      if (photoError) {
        setError(photoError);
        return;
      }
    }
    // --------------------------------------------------
    // Publish Validation
    // --------------------------------------------------
    if (action === "publicActive") {
      if (!cleanTitle) {
        setError("Event title is required.");
        return;
      }
      if (!categoryID) {
        setError(
          "Please select an event category."
        );
        return;
      }
      if (
        !categories.some(
          (category) =>
            category.categoryID === categoryID
        )
      ) {
        setError(
          "Please select a valid event category."
        );
        return;
      }
      if (!cleanDescription) {
        setError(
          "Event description is required."
        );
        return;
      }
      if (!startISO || !endISO) {
        setError(
          "Start and end dates/times are required and must be valid."
        );
        return;
      }
      if (
        new Date(startISO).getTime() <= Date.now()
      ) {
        setError(
          "Published events must start in the future."
        );
        return;
      }
      if (
        new Date(endISO) <= new Date(startISO)
      ) {
        setError(
          "The event must end after its start time."
        );
        return;
      }
      if (!stateCode || locationId === null) {
        setError("Please select a state and city or town before publishing.");
        return;
      }
      if (!cleanLocation) {
        setError(
          "Event address or location is required."
        );
        return;
      }
      if (cost.trim() === "") {
        setError(
          "Event cost is required. Enter 0 for free."
        );
        return;
      }
      if (!hasEventPhoto) {
        setError(
          "Please upload an event photo before publishing."
        );
        return;
      }
    }
    // --------------------------------------------------
    // Event Data
    // --------------------------------------------------
    const eventData = {
      eventTitle: cleanTitle || null,
      categoryID: categoryID || null,
      eventDescription:
        cleanDescription || null,
      eventStartTime: startISO,
      eventEndTime: endISO,
      eventLocation: cleanLocation || null,
      locationId,
      eventCost: parsedCost,
      isFeatured,
      status: action,
    };
    // --------------------------------------------------
    // Save to Supabase
    // --------------------------------------------------
    setSaving(true);
    try {
      if (editEventID) {
        // --------------------------------------------------
        // Update Existing Draft
        // --------------------------------------------------
        if (action !== "drafted") {
          throw new Error(
            "Save your changes before publishing from the event details page."
          );
        }
        await updateEvent(
          editEventID,
          {
            ...eventData,
            status: "drafted",
          },
          {
            photo,
            removeExistingImage,
          }
        );
        // Return to the updated event.
        router.replace(eventDetailsHref);
        router.refresh();
      } else {
        // --------------------------------------------------
        // Create New Event
        // --------------------------------------------------
        await createEvent(eventData, photo);
        router.replace("/events/my_events");
        router.refresh();
      }
    } catch (saveError) {
        console.error("Event save failed:", saveError);

        if (
          saveError &&
          typeof saveError === "object" &&
          "message" in saveError &&
          typeof saveError.message === "string"
        ) {
          setError(saveError.message);
        } else {
          setError(
            action === "publicActive"
              ? "Unable to publish event."
              : "Unable to save event."
          );
        }
      } finally {
        setSaving(false);
      }
  }
  // --------------------------------------------------
  // Loading State
  // --------------------------------------------------
  if (loading) {
    return (
      <main className={styles.page}>
        <div className={styles.card}>
          <p className={styles.message}>
            {isEditMode
              ? "Loading event details..."
              : "Loading event form..."}
          </p>
        </div>
      </main>
    );
  }
  // --------------------------------------------------
  // Authentication State
  // --------------------------------------------------
  if (!signedIn) {
    return (
      <main className={styles.page}>
        <div className={styles.card}>
          <p className={styles.eyebrow}>
            EVENT MANAGEMENT
          </p>
          <h1 className={styles.title}>
            {isEditMode
              ? "Edit Event"
              : "Create an Event"}
          </h1>
          <p className={styles.subtitle}>
            You must be logged in to manage events.
          </p>
          {error && (
            <p
              role="alert"
              className={styles.error}
            >
              {error}
            </p>
          )}
          <Link
            href="/login"
            className={styles.primaryButton}
          >
            Log In
          </Link>
        </div>
      </main>
    );
  }
  // --------------------------------------------------
  // Edit Loading / Permission Error
  // --------------------------------------------------
  if (isEditMode && !editLoaded) {
    return (
      <main className={styles.page}>
        <div className={styles.card}>
          <p className={styles.eyebrow}>
            EVENT MANAGEMENT
          </p>
          <h1 className={styles.title}>
            Unable to Edit Event
          </h1>
          <p
            role="alert"
            className={styles.error}
          >
            {error ||
              "Unable to load the selected event."}
          </p>
          <Link
            href={isEditMode ? eventDetailsHref : "/events/my_events"}
            className={styles.backLink}
          >
            Back to My Events
          </Link>
        </div>
      </main>
    );
  }
  // --------------------------------------------------
  // Event Form
  // --------------------------------------------------
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        {/* ----------------------------------------
            Page Header
        ---------------------------------------- */}
        <div className={styles.topRow}>
          <div>
            <p className={styles.eyebrow}>EVENT MANAGEMENT</p>

            <h1 className={styles.title}>
              {isEditMode ? "Edit Event" : "Create an Event"}
            </h1>

            <p className={styles.subtitle}>
              {isEditMode
                ? "Update your draft event details and save your changes."
                : "Fill in your event details, then save a draft or publish your event."}
            </p>
          </div>

          <div className={styles.headerActions}>
            {!isEditMode && (
              <button
                type="button"
                className={styles.aiButton}
                disabled={
                  saving ||
                  aiGenerating ||
                  !eventUsage
                }
                onClick={() => {
                  if (!canUseAI) {
                    router.push("/packages");
                    return;
                  }

                  setShowAI((previous) => !previous);
                }}
              >
                <span>✦</span>
                {showAI && canUseAI ? "Close AI Creator" : "Create with AI"}

                {eventUsage && !canUseAI && (
                  <span className={styles.aiBadge}>PRO</span>
                )}
              </button>
            )}

            <Link
              href={eventDetailsHref}
              className={styles.backLink}
            >
              {isEditMode ? "Back to Event" : "Back to My Events"}
            </Link>
          </div>
        </div>
        {/* Allowance goes AFTER topRow */}
        {!isEditMode && eventUsage && (
          <div className={styles.allowanceCard}>
            <div className={styles.allowanceHeader}>
              <strong>Monthly Event Allowance</strong>
              <span className={styles.packageBadge}>
                {eventUsage.packageName}
              </span>
            </div>
            <div className={styles.allowanceStats}>
              <span>
                <strong>{eventUsage.used} / {eventUsage.limit}</strong>
                {" "}events published
              </span>
              <span>
                Resets{" "}
                {new Date(
                  Date.UTC(
                    new Date().getUTCFullYear(),
                    new Date().getUTCMonth() + 1,
                    1
                  )
                ).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  timeZone: "UTC",
                })}
              </span>
            </div>
            <div className={styles.allowanceTrack}>
              <div
                className={styles.allowanceFill}
                style={{
                  width: `${
                    eventUsage.limit > 0
                      ? Math.min(
                          100,
                          (eventUsage.used / eventUsage.limit) * 100
                        )
                      : 100
                  }%`,
                }}
              />
            </div>
            {limitReached && (
              <p id="publish-status" className={styles.allowanceWarning}>
                Monthly publishing limit reached. You can still create and edit drafts.
                Cancelled events and drafts do not use a publishing slot. Your allowance
                resets on {allowanceResetDate} (UTC).
              </p>
            )}
          </div>
        )}
        {!isEditMode && !eventUsage && (
          <div className={styles.allowanceWarning}>
            <p id="publish-status" role="status">
              {refreshingUsage
                ? "Checking your publishing allowance..."
                : "Publishing allowance could not be verified. You can still save drafts."}
            </p>
            {!refreshingUsage && usageError && <p>{usageError}</p>}
            <button
              type="button"
              className={styles.retryButton}
              disabled={refreshingUsage || saving}
              onClick={() => void refreshEventUsage()}
            >
              {refreshingUsage ? "Checking..." : "Retry allowance check"}
            </button>
          </div>
        )}
        {!isEditMode && showAI && canUseAI && (
          <div className={styles.aiPanel}>
            <div className={styles.aiPanelHeader}>
              <div>
                <h2 className={styles.aiTitle}>
                  ✦ AI Event Creator
                </h2>

                <p className={styles.helpText}>
                  Describe your event and let AI fill in the details.
                </p>
              </div>

              <button
                type="button"
                className={styles.aiCloseButton}
                disabled={aiGenerating}
                onClick={() => setShowAI(false)}
                aria-label="Close AI creator"
              >
                x
              </button>
            </div>

            <div className={styles.field}>
              <label
                htmlFor="aiDescription"
                className={styles.label}
              >
                Describe your event
              </label>

              <textarea
                id="aiDescription"
                className={styles.textarea}
                value={aiDescription}
                onChange={(e) => setAiDescription(e.target.value)}
                placeholder="Describe your event, including its location, date, time, and cost..."
                maxLength={2000}
                rows={5}
                disabled={aiGenerating}
              />

              <p className={styles.helpText}>
                {aiDescription.length}/2000 characters
              </p>
            </div>

            {aiError && (
              <p role="alert" className={styles.error}>
                {aiError}
              </p>
            )}

            <div className={styles.aiPanelFooter}>
              <p className={styles.helpText}>
                Review generated details before publishing.
              </p>

              <button
                type="button"
                className={styles.aiButton}
                onClick={() => void handleGenerateEvent()}
                disabled={
                  aiGenerating ||
                  saving ||
                  !aiDescription.trim()
                }
              >
                {aiGenerating ? "Generating..." : "✦ Generate Event"}
              </button>
            </div>
          </div>
        )}
        {/* ----------------------------------------
            Event Form Fields
        ---------------------------------------- */}
        <div className={styles.form}>
          {/* ----------------------------------------
              Row 1: Event Title
          ---------------------------------------- */}
          <div className={styles.field}>
            <label
              htmlFor="eventTitle"
              className={styles.label}
            >
              Event Title
            </label>
            <input
              id="eventTitle"
              type="text"
              className={styles.input}
              value={title}
              maxLength={MAX_TITLE_LENGTH}
              placeholder="Enter event title"
              onChange={(event) =>
                setTitle(event.target.value)
              }
              disabled={saving}
            />
            <p className={styles.helpText}>
              {title.length}/{MAX_TITLE_LENGTH} characters
            </p>
          </div>
          {/* ----------------------------------------
              Row 2: Category / Event Cost
          ---------------------------------------- */}
          <div className={styles.twoColumns}>
            {/* Category */}
            <div className={styles.field}>
              <label
                htmlFor="category"
                className={styles.label}
              >
                Category
              </label>
              <select
                id="category"
                className={styles.input}
                value={categoryID}
                onChange={(event) =>
                  setCategoryID(event.target.value)
                }
                disabled={saving}
              >
                <option value="">
                  Select a category
                </option>
                {categories.map((category) => (
                  <option
                    key={category.categoryID}
                    value={category.categoryID}
                  >
                    {category.categoryName}
                  </option>
                ))}
              </select>
              {categoryError && (
                <p
                  role="alert"
                  className={styles.error}
                >
                  {categoryError}{" "}
                  <button
                    type="button"
                    className={styles.retryButton}
                    onClick={() => void load()}
                    disabled={saving}
                  >
                    Retry
                  </button>
                </p>
              )}
            </div>
            {/* Event Cost */}
            <div className={styles.field}>
              <label
                htmlFor="eventCost"
                className={styles.label}
              >
                Event Cost
              </label>
              <div className={styles.costField}>
                <span className={styles.costSymbol}>
                  $
                </span>
                <input
                  id="eventCost"
                  type="text"
                  inputMode="decimal"
                  className={styles.costInput}
                  value={cost}
                  placeholder="0.00"
                  maxLength={10}
                  disabled={saving}
                  onChange={(event) => {
                    const value =
                      event.target.value;
                    if (
                      /^\d*(\.\d{0,2})?$/.test(value)
                    ) {
                      setCost(value);
                    }
                  }}
                />
              </div>
              <p className={styles.helpText}>
                Enter 0 for a free event. Maximum:
                $9,999.99.
              </p>
            </div>
          </div>
          {/* ----------------------------------------
              Row 3: Event Description
          ---------------------------------------- */}
          <div className={styles.field}>
            <label
              htmlFor="eventDescription"
              className={styles.label}
            >
              Event Description
            </label>
            <textarea
              id="eventDescription"
              className={styles.textarea}
              value={description}
              maxLength={MAX_DESCRIPTION_LENGTH}
              placeholder="Describe your event..."
              rows={6}
              disabled={saving}
              onChange={(event) =>
                setDescription(event.target.value)
              }
            />
            <p className={styles.helpText}>
              {description.length}/{MAX_DESCRIPTION_LENGTH} characters
            </p>
          </div>
          {/* ----------------------------------------
              Row 4: Start Date / End Date
          ---------------------------------------- */}
          <div className={styles.twoColumns}>
            <EventDateField
              label="Event Start Date"
              value={startTime}
              onChange={handleStartDateChange}
              minDate={getTodayLocal()}
            />
            <EventDateField
              label="Event End Date"
              value={endTime}
              onChange={setEndTime}
              minDate={
                startTime.date &&
                startTime.date > getTodayLocal()
                  ? startTime.date
                  : getTodayLocal()
              }
            />
          </div>
          {/* ----------------------------------------
              Row 5: Start Time / End Time
          ---------------------------------------- */}
          <div className={styles.twoColumns}>
            <EventTimeField
              label="Event Start Time"
              value={startTime}
              onChange={setStartTime}
            />
            <EventTimeField
              label="Event End Time"
              value={endTime}
              onChange={setEndTime}
            />
          </div>
          {/* ----------------------------------------
              Row 6: Event Area
          ---------------------------------------- */}
          <fieldset
            className={styles.eventAreaPicker}
            aria-label="Event area"
            disabled={saving || aiGenerating}
          >
            <LocationPicker
              idPrefix="event"
              stateCode={stateCode}
              locationId={locationId}
              locationName={locationName}
              onStateChange={(code) => {
                setStateCode(code);
                setLocationId(null);
                setLocationName("");
              }}
              onSelect={(selected) => {
                setLocationId(selected?.id ?? null);
                setLocationName(selected?.name ?? "");
              }}
            />
            <p className={styles.helpText}>
              Helps people discover events in their area.
            </p>
          </fieldset>
          {/* ----------------------------------------
              Event Address / Featured Post
          ---------------------------------------- */}
          <div className={styles.twoColumns}>
            <div className={styles.field}>
              <label
                htmlFor="eventLocation"
                className={styles.label}
              >
                Event Address / Venue
              </label>
              <AddressAutocomplete
                value={location}
                onChange={setLocation}
                disabled={saving}
              />
            </div>
            {/* Featured Post */}
            <div className={styles.field}>
              <span className={styles.label}>
                Featured Post?
              </span>
              <div className={styles.featureRow}>
                <div>
                  <p className={styles.helpText}>Mark this event as featured.</p>
                  {eventUsage && (
                    <p className={styles.helpText}>
                      {eventUsage.featuredUsed} / {eventUsage.featuredLimit} featured posts used
                    </p>
                  )}
                  <p className={styles.helpText}>{featuredMessage}</p>
                  {usageError && !eventUsage && (
                    <p className={styles.helpText}>{usageError}</p>
                  )}
                </div>
                <label className={styles.switchWrap}>
                  <input
                    id="featured"
                    type="checkbox"
                    role="switch"
                    aria-label="Featured Post"
                    checked={isFeatured}
                    disabled={saving || (!canFeature && !isFeatured)}
                    onChange={(event) =>
                      setIsFeatured(
                        event.target.checked
                      )
                    }
                  />
                  <span
                    className={styles.switchSlider}
                    aria-hidden="true"
                  />
                </label>
              </div>
            </div>
          </div>
          {/* ----------------------------------------
              Row 7: Event Photo Upload
          ---------------------------------------- */}
          <div className={styles.field}>
            <label
              htmlFor="eventPhoto"
              className={styles.label}
            >
              Event Photo
            </label>
            <div className={styles.uploadBox}>
              {displayedPhotoURL ? (
                <>
                  {/* Image Preview */}
                  <img
                    src={displayedPhotoURL}
                    alt="Event photo preview"
                    className={styles.photoPreview}
                  />
                  {/* Image Details */}
                  <div className={styles.photoDetails}>
                    <strong>
                      {photo?.name ??
                        "Current event photo"}
                    </strong>
                    {photo && (
                      <p className={styles.helpText}>
                        {(
                          photo.size /
                          (1024 * 1024)
                        ).toFixed(2)}{" "}
                        MB
                      </p>
                    )}
                  </div>
                  {/* Change / Crop / Remove */}
                  <div className={styles.photoActions}>
                    {/* Change Photo */}
                    <label
                      htmlFor="eventPhoto"
                      className={styles.changePhotoButton}
                      aria-disabled={saving}
                    >
                      Change Photo
                    </label>
                    {/* Crop Photo */}
                    <button
                      type="button"
                      className={styles.cropPhotoButton}
                      disabled={
                        saving || !originalPhoto
                      }
                      onClick={handleRecropPhoto}
                    >
                      Crop
                    </button>
                    {/* Remove Photo */}
                    <button
                      type="button"
                      className={styles.removePhotoButton}
                      disabled={saving}
                      onClick={handleRemovePhoto}
                    >
                      Remove Photo
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Empty Upload State */}
                  <div className={styles.uploadIcon}>
                    +
                  </div>
                  <strong>
                    Upload an Event Photo
                  </strong>
                  <p className={styles.helpText}>
                    JPG, PNG, or WebP. Maximum file
                    size: 5 MB.
                  </p>
                  <label
                    htmlFor="eventPhoto"
                    className={styles.changePhotoButton}
                    aria-disabled={saving}
                  >
                    Choose Photo
                  </label>
                </>
              )}
              {/* Hidden File Input */}
              <input
                ref={photoInputRef}
                id="eventPhoto"
                type="file"
                accept={EVENT_IMAGE_ACCEPT}
                className={styles.hiddenFileInput}
                onChange={handlePhotoChange}
                onClick={(event) => {
                  // Allow choosing the same file again.
                  event.currentTarget.value = "";
                }}
                disabled={saving}
              />
            </div>
          </div>
          {/* ----------------------------------------
              Error Message
          ---------------------------------------- */}
          {error && (
            <p
              role="alert"
              className={styles.error}
            >
              {error}
            </p>
          )}
          {/* ----------------------------------------
              Action Buttons
          ---------------------------------------- */}
          <div className={styles.actions}>
            {/* Cancel / Back */}
            <Link
              href={eventDetailsHref}
              className={styles.ghostButton}
              aria-disabled={saving}
              onClick={(event: React.MouseEvent<HTMLAnchorElement>) => {
                if (saving) {
                  event.preventDefault();
                }
              }}
            >
              Cancel
            </Link>
            {isEditMode ? (
              /* Save Existing Draft */
              <button
                type="button"
                className={styles.primaryButton}
                disabled={saving || !!photoToCrop}
                onClick={() =>
                  void handleSave("drafted")
                }
              >
                {saving
                  ? "Saving..."
                  : "Save Changes"}
              </button>
            ) : (
              <>
                {/* Save New Draft */}
                <button
                  type="button"
                  className={styles.secondaryAction}
                  disabled={saving || !!photoToCrop}
                  onClick={() =>
                    void handleSave("drafted")
                  }
                >
                  {saving
                    ? "Saving..."
                    : "Save as Draft"}
                </button>
                {/* Publish New Event */}
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={Boolean(publishBlockedReason)}
                  aria-describedby={!eventUsage || limitReached ? "publish-status" : undefined}
                  aria-busy={saving || refreshingUsage}
                  style={publishBlockedReason ? {
                    cursor: saving || refreshingUsage ? "wait" : "not-allowed",
                  } : undefined}
                  onClick={() =>
                    void handleSave("publicActive")
                  }
                >
                  {publishButtonLabel}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
      {/* ----------------------------------------
          Image Cropping Modal
      ---------------------------------------- */}
      {photoToCrop && (
        <ImageCropper
          file={photoToCrop}
          onApply={handleApplyCrop}
          onCancel={handleCancelCrop}
        />
      )}
    </main>
  );
}
