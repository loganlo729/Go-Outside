import React, {
  useEffect,
  useCallback,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  SafeAreaView,
} from "react-native-safe-area-context";

import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";

import * as ImagePicker from "expo-image-picker";

import {
  useLocalSearchParams,
  useRouter,
  useFocusEffect,
} from "expo-router";

import EventImageCropper from "../../../src/components/events/EventImageCropper";

import AddressAutocomplete from "../../../src/components/events/AddressAutocomplete";

import LocationPicker from "../../../../web/src/components/common/LocationPicker";

import {
  createEvent,
  getEventByID,
  getEventCategories,
  type EventImage,
} from "../../../src/services/events";

import {
  updateMobileEvent,
} from "../../../src/services/eventManagement";

import type {
  CategoryRecord,
} from "../../../src/types/event";

import {
  MAX_COST,
  MAX_DESCRIPTION,
  MAX_IMAGE_BYTES,
  MAX_TITLE,
  emptyDateTime,
  localDate,
  toISO,
  validateCost,
  type EventDateTime,
} from "../../../src/utils/eventValidation";

import { supabase } from "../../../src/lib/supabase";
import { theme } from "../../../src/constants/theme";

// --------------------------------------------------
// Constants
// --------------------------------------------------

const green = theme.colors.primary;

type MonthlyEventUsage = {
  packageName: string;
  used: number;
  limit: number;
    featuredUsed: number;
    featuredLimit: number;
  resetsAt: string;
  aiAssistedCreation: boolean;
};

async function getMonthlyEventUsage(userID: string): Promise<MonthlyEventUsage> {
  const { data: subscription, error: subscriptionError } = await supabase
    .from("UserPackage")
    .select("packageID, Package(packageName, eventMonthPostCount, featuredPosts, aiAssistedCreation)")
    .eq("userID", userID)
    .eq("active", true)
    .single();

  if (subscriptionError) throw new Error(subscriptionError.message);

  const packageData = Array.isArray(subscription.Package)
    ? subscription.Package[0]
    : subscription.Package;

  if (!packageData || !Number.isInteger(packageData.eventMonthPostCount)) {
    throw new Error("Unable to find your active package allowance.");
  }

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  const monthlyEvents = () => supabase
    .from("Event")
    .select("eventID", { count: "exact", head: true })
    .eq("userID", userID)
    .gte("createdDate", monthStart.toISOString())
    .lt("createdDate", nextMonth.toISOString());
  // Use the same publishing count as the web app and database trigger.
  // Drafts and cancelled events are excluded; featured quota is unchanged.
  const [events, featuredEvents] = await Promise.all([
    supabase.rpc("get_monthly_published_event_count"),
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

  return {
    packageName: packageData.packageName,
    used: publishedCount,
      featuredUsed: featuredEvents.count,
      featuredLimit: packageData.featuredPosts ?? 0,
    limit: packageData.eventMonthPostCount,
    resetsAt: nextMonth.toISOString(),
    aiAssistedCreation: packageData.aiAssistedCreation === true,
  };
}

type PickerTarget =
  | "startDate"
  | "endDate"
  | "startTime"
  | "endTime";

// --------------------------------------------------
// Date Helpers
// --------------------------------------------------

function dateFromValue(
  value: EventDateTime
): Date {
  return new Date(
    toISO(value) ?? new Date().toISOString()
  );
}

function fromISO(
  value: string | null
): EventDateTime {
  if (!value) {
    return emptyDateTime();
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return emptyDateTime();
  }

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    date.getDate()
  ).padStart(2, "0");

  const hour = date.getHours();

  return {
    date: `${year}-${month}-${day}`,
    hour: String(hour % 12 || 12),
    minute: String(
      date.getMinutes()
    ).padStart(2, "0"),
    period: hour >= 12 ? "PM" : "AM",
  };
}

function updateTime(
  value: EventDateTime,
  selected: Date
): EventDateTime {
  const hour = selected.getHours();

  return {
    ...value,
    hour: String(hour % 12 || 12),
    minute: String(
      selected.getMinutes()
    ).padStart(2, "0"),
    period: hour >= 12 ? "PM" : "AM",
  };
}

function base64Size(value: string): number {
  const padding = value.endsWith("==")
    ? 2
    : value.endsWith("=")
      ? 1
      : 0;

  return (
    Math.floor(value.length * 3 / 4) -
    padding
  );
}

// --------------------------------------------------
// Create / Edit Event Screen
// --------------------------------------------------

export default function CreateEventScreen() {
  const router = useRouter();

  const { edit } = useLocalSearchParams<{
    edit?: string;
  }>();

  const editEventID =
    typeof edit === "string" && edit
      ? edit
      : null;

  const isEditMode = Boolean(editEventID);

  const returnPath = editEventID
    ? {
        pathname: "/events/[eventID]" as const,
        params: {
          eventID: editEventID,
          from: "my_events",
        },
      }
    : "/events/my_events" as const;

  // --------------------------------------------------
  // Form State
  // --------------------------------------------------

  const [title, setTitle] = useState("");
  const [categoryID, setCategoryID] =
    useState("");
  const [description, setDescription] =
    useState("");

  const [start, setStart] =
    useState<EventDateTime>(emptyDateTime);

  const [end, setEnd] =
    useState<EventDateTime>(emptyDateTime);

  const [location, setLocation] =
    useState("");

  // The address remains separate from the selected city/town.
  const [stateCode, setStateCode] = useState("");
  const [locationId, setLocationId] = useState<number | null>(null);
  const [locationName, setLocationName] = useState("");
  const [areaPickerVersion, setAreaPickerVersion] = useState(0);

  const [cost, setCost] =
    useState("0");

  const [featured, setFeatured] =
    useState(false);
  const [originalFeatured, setOriginalFeatured] = useState(false);
  const [draftCreatedDate, setDraftCreatedDate] = useState<string | null>(null);

  // --------------------------------------------------
  // Photo State
  // --------------------------------------------------

  const [photo, setPhoto] =
    useState<EventImage | null>(null);

  const [originalPhoto, setOriginalPhoto] =
    useState<ImagePicker.ImagePickerAsset | null>(
      null
    );

  const [photoToCrop, setPhotoToCrop] =
    useState<ImagePicker.ImagePickerAsset | null>(
      null
    );

  const [existingImageURL, setExistingImageURL] =
    useState<string | null>(null);

  const [
    removeExistingImage,
    setRemoveExistingImage,
  ] = useState(false);

  const [editLoaded, setEditLoaded] =
    useState(false);

  const displayedPhotoURL =
    photo?.uri ??
    (removeExistingImage
      ? null
      : existingImageURL);

  // --------------------------------------------------
  // UI State
  // --------------------------------------------------

  const [categories, setCategories] =
    useState<CategoryRecord[]>([]);

  const [categoryOpen, setCategoryOpen] =
    useState(false);

  const [picker, setPicker] =
    useState<PickerTarget | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [signedIn, setSignedIn] =
    useState(false);

  const [error, setError] =
    useState("");

  // --------------------------------------------------
  // Monthly Event Allowance
  // --------------------------------------------------

  const [eventUsage, setEventUsage] = useState<MonthlyEventUsage | null>(null);
  const [usageError, setUsageError] = useState("");
  const [usageLoading, setUsageLoading] = useState(true);
  const usageRequestID = useRef(0);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiDescription, setAiDescription] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState("");

  // One allowance loader for initial focus, return navigation and manual retry.
  // Ignore outdated responses if another check starts or the screen loses focus.
  const refreshEventUsage = useCallback(async () => {
    const requestID = ++usageRequestID.current;
    setUsageLoading(true);
    setUsageError("");
    try {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) throw new Error(error?.message || "Sign in to continue.");
      const usage = await getMonthlyEventUsage(user.id);
      if (requestID === usageRequestID.current) setEventUsage(usage);
    } catch (err) {
      if (requestID !== usageRequestID.current) return;
      console.error("Event allowance check failed:", err);
      setEventUsage(null);
      setUsageError(err instanceof Error ? err.message : "Unable to verify your event allowance.");
    } finally {
      if (requestID === usageRequestID.current) setUsageLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refreshEventUsage();
    return () => { usageRequestID.current += 1; };
  }, [refreshEventUsage]));

  async function generateEvent() {
    if (aiGenerating || saving || !eventUsage?.aiAssistedCreation) return;
    if (!aiDescription.trim()) { setAiError("Describe your event first."); return; }
    setAiGenerating(true);
    setAiError("");
    try {
      const base = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "");
      if (!base) throw new Error("EXPO_PUBLIC_API_URL is not configured.");
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session) throw new Error("Sign in to continue.");
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const response = await fetch(`${base}/api/events/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ description: aiDescription.trim(), timeZone, timezone: timeZone, localDate: localDate() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : data.message || "Unable to generate event.");
      if (typeof data.eventTitle === "string") setTitle(data.eventTitle.slice(0, MAX_TITLE));
      if (typeof data.eventDescription === "string") setDescription(data.eventDescription.slice(0, MAX_DESCRIPTION));
      if (typeof data.eventLocation === "string") {
        setLocation(data.eventLocation);
        // A generated address may not be in the user's profile city.
        setStateCode("");
        setLocationId(null);
        setLocationName("");
        setAreaPickerVersion((previous) => previous + 1);
      }
      if (typeof data.eventCost === "number" && Number.isFinite(data.eventCost) && data.eventCost >= 0) setCost(String(data.eventCost));
      const category = categories.find(c => c.categoryID === data.categoryID || (typeof data.categoryName === "string" && c.categoryName.toLowerCase() === data.categoryName.trim().toLowerCase()));
      if (category) setCategoryID(category.categoryID);
      // Offset-bearing timestamps represent instants; offset-free values represent local wall time.
      if (typeof data.eventStartTime === "string") setStart(fromISO(data.eventStartTime));
      if (typeof data.eventEndTime === "string") setEnd(fromISO(data.eventEndTime));
      setAiOpen(false);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Unable to generate event.");
    } finally { setAiGenerating(false); }
  }

  const limitReached = eventUsage !== null && eventUsage.used >= eventUsage.limit;
  const publicationBlocked = usageLoading || !eventUsage || limitReached;
  const draftSaveDisabled = saving || aiGenerating || !!photoToCrop;
  const publishDisabled = draftSaveDisabled || publicationBlocked;
  const publishButtonLabel = saving
    ? "Saving..."
    : photoToCrop
      ? "Finish Photo Crop"
      : aiGenerating
        ? "Generating Event..."
        : usageLoading
          ? "Checking Allowance..."
          : !eventUsage
            ? "Publishing Unavailable"
            : limitReached
              ? "Monthly Limit Reached"
              : "Publish Event";
  const allowanceResetDate = new Date(eventUsage?.resetsAt ?? new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)
  ).toISOString()).toLocaleDateString("en-US", {
    month: "long", day: "numeric", timeZone: "UTC",
  });
  const publishBlockedReason = usageLoading
    ? "Checking your monthly publishing allowance. You can still save drafts."
    : !eventUsage
      ? "Your publishing allowance could not be verified. Retry the check or save as a draft."
      : limitReached
        ? `Your ${eventUsage.packageName} plan has used ${eventUsage.used} of ${eventUsage.limit} event posts. You can still create and edit drafts. Cancel a published event from this month, upgrade your plan, or wait until ${allowanceResetDate} (UTC).`
        : "";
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


  // --------------------------------------------------
  // Load User / Categories / Existing Draft
  // --------------------------------------------------

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      setEditLoaded(false);
      setOriginalFeatured(false);
      setDraftCreatedDate(null);
      setFeatured(false);
      setStateCode("");
      setLocationId(null);
      setLocationName("");

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) {
          throw authError;
        }

        if (!active) return;

        setSignedIn(Boolean(user));

        if (!user) {
          return;
        }

        const result =
          await getEventCategories();

        if (!active) return;

        setCategories(result);

        // New events default to the profile area. A failed lookup must
        // not prevent the user from choosing a city manually.
        if (!editEventID) {
          try {
            const { data: profile, error: profileError } = await supabase
              .from("Profile")
              .select("locationID, stateCode")
              .eq("userID", user.id)
              .maybeSingle();

            if (!active) return;
            if (profileError) throw profileError;

            setStateCode(profile?.stateCode ?? "");

            if (profile?.locationID != null) {
              const { data: profileLocation, error: locationError } = await supabase
                .from("Location")
                .select("id, locationName, stateCode")
                .eq("id", profile.locationID)
                .maybeSingle();

              if (!active) return;
              if (locationError) throw locationError;

              if (profileLocation) {
                setLocationId(profileLocation.id);
                setLocationName(profileLocation.locationName);
                setStateCode(profileLocation.stateCode);
              }
            }
          } catch (profileError) {
            if (!active) return;
            console.warn("Unable to prefill event area from profile:", profileError);
          }
        }

        // Edit mode: load the draft.

        if (editEventID) {
          const existing =
            await getEventByID(editEventID);

          if (!existing) {
            throw new Error(
              "Event not found."
            );
          }

          if (existing.userID !== user.id) {
            throw new Error(
              "Only the event owner can edit this event."
            );
          }

          if (existing.status !== "drafted") {
            throw new Error(
              "Only draft events can be edited."
            );
          }

          if (!active) return;

          // Prepopulate all fields.

          setTitle(
            existing.eventTitle ?? ""
          );

          setCategoryID(
            existing.categoryID ?? ""
          );

          setDescription(
            existing.eventDescription ?? ""
          );

          setStart(
            fromISO(
              existing.eventStartTime
            )
          );

          setEnd(
            fromISO(
              existing.eventEndTime
            )
          );

          setLocation(
            existing.eventLocation ?? ""
          );

          // Restore the draft's area, never the user's profile default.
          if (existing.locationId != null) {
            const { data: selectedLocation, error: locationError } = await supabase
              .from("Location")
              .select("id, locationName, stateCode")
              .eq("id", existing.locationId)
              .single();

            if (!active) return;
            if (locationError) throw new Error(locationError.message);
            if (!selectedLocation) throw new Error("Unable to load the draft's event area.");

            setLocationId(selectedLocation.id);
            setLocationName(selectedLocation.locationName);
            setStateCode(selectedLocation.stateCode);
          }

          setCost(
            String(existing.eventCost ?? 0)
          );

          setFeatured(
            Boolean(existing.isFeatured)
          );
          setOriginalFeatured(Boolean(existing.isFeatured));
          setDraftCreatedDate(existing.createdDate);

          // Existing stored photo.

          setExistingImageURL(
            existing.eventImageURL ?? null
          );

          setPhoto(null);
          setOriginalPhoto(null);
          setPhotoToCrop(null);
          setRemoveExistingImage(false);

          setEditLoaded(true);
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load event form."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [editEventID]);

  // --------------------------------------------------
  // Select Photo
  // --------------------------------------------------

  async function pickImage() {
    if (saving || photoToCrop) {
      return;
    }

    try {
      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: false,
          quality: 1,
          base64: true,
        });

      if (result.canceled) {
        return;
      }

      const asset = result.assets[0];

      if (!asset) return;

      if (
        asset.mimeType !== "image/jpeg" &&
        asset.mimeType !== "image/png" &&
        asset.mimeType !== "image/webp"
      ) {
        setError(
          "Choose a JPG, PNG, or WebP photo."
        );
        return;
      }

      const size =
        asset.fileSize ??
        (asset.base64
          ? base64Size(asset.base64)
          : 0);

      if (
        size < 1 ||
        size > MAX_IMAGE_BYTES
      ) {
        setError(
          "Choose a photo no larger than 5 MB."
        );
        return;
      }

      if (
        !asset.width ||
        !asset.height
      ) {
        throw new Error(
          "Unable to read image dimensions."
        );
      }

      // Crop before accepting the photo.

      setPhotoToCrop(asset);
      setError("");
    } catch (pickError) {
      setError(
        pickError instanceof Error
          ? pickError.message
          : "Unable to select photo."
      );
    }
  }

  // --------------------------------------------------
  // Apply Cropped Photo
  // --------------------------------------------------

  function handleApplyCrop(cropped: {
    uri: string;
    width: number;
    height: number;
    base64: string;
  }) {
    if (!photoToCrop) return;

    const size = base64Size(
      cropped.base64
    );

    if (
      size < 1 ||
      size > MAX_IMAGE_BYTES
    ) {
      setError(
        "Cropped image must be no larger than 5 MB."
      );
      return;
    }

    // Keep the source for recropping.

    setOriginalPhoto(photoToCrop);

    // Upload the resulting JPEG.

    setPhoto({
      uri: cropped.uri,
      base64: cropped.base64,
      mimeType: "image/jpeg",
      size,
    });

    setRemoveExistingImage(false);
    setPhotoToCrop(null);
    setError("");
  }

  // --------------------------------------------------
  // Remove Photo
  // --------------------------------------------------

  function removePhoto() {
    if (saving) return;

    setPhoto(null);
    setOriginalPhoto(null);
    setPhotoToCrop(null);

    if (isEditMode) {
      setRemoveExistingImage(true);
    }

    setError("");
  }

  // --------------------------------------------------
  // Native Date / Time Picker
  // --------------------------------------------------

  function openPicker(target: PickerTarget) {
    setError("");

    if (Platform.OS === "android") {
      const isStart =
        target.startsWith("start");

      const isDate =
        target.endsWith("Date");

      const value = isStart
        ? dateFromValue(start)
        : dateFromValue(end);

      const currentValue =
        isDate && !isStart && !end.date
          ? start.date
            ? new Date(
                `${start.date}T12:00:00`
              )
            : new Date()
          : value;

      DateTimePickerAndroid.open({
        value: currentValue,
        mode: isDate ? "date" : "time",
        is24Hour: false,
        minimumDate: isDate
          ? target === "startDate"
            ? today
            : minEnd
          : undefined,
        onChange: (event, selected) => {
          if (
            event.type === "set" &&
            selected
          ) {
            applyPickerValue(
              target,
              selected
            );
          }
        },
      });

      return;
    }

    setPicker(target);
  }

  function applyPickerValue(
    target: PickerTarget,
    selected: Date
  ) {
    if (target === "startDate") {
      const date = localDate(selected);

      setStart((previous) => ({
        ...previous,
        date,
      }));

      // Default end date to start date.

      setEnd((previous) => ({
        ...previous,
        date,
      }));

      return;
    }

    if (target === "endDate") {
      const date = localDate(selected);

      if (
        date <
        (start.date || localDate())
      ) {
        setError(
          "End date cannot precede start date."
        );
        return;
      }

      setEnd((previous) => ({
        ...previous,
        date,
      }));

      return;
    }

    if (target === "startTime") {
      setStart((previous) =>
        updateTime(previous, selected)
      );
      return;
    }

    if (target === "endTime") {
      setEnd((previous) =>
        updateTime(previous, selected)
      );
    }
  }

  function onPickerChange(
    event: DateTimePickerEvent,
    selected?: Date
  ) {
    if (
      event.type !== "set" ||
      !selected ||
      !picker
    ) {
      return;
    }

    applyPickerValue(
      picker,
      selected
    );
  }

  // --------------------------------------------------
  // Save Draft / Publish / Edit
  // --------------------------------------------------

  async function save(
    status: "drafted" | "publicActive"
  ) {
    if (
      saving || aiGenerating ||
      photoToCrop ||
      (isEditMode && !editLoaded)
    ) {
      return;
    }

    setError("");

    if (featured && !canFeature) {
      setError(featuredMessage);
      return;
    }


    // The publishing cap never blocks saving an ordinary draft.
    if (status === "publicActive" && publicationBlocked) {
      setError(publishBlockedReason);
      return;
    }

    const cleanTitle = title.trim();
    const cleanDescription =
      description.trim();
    const cleanLocation = location.trim();

    // Cost validation.

    const costError = validateCost(cost);

    if (costError) {
      setError(costError);
      return;
    }

    // Length validation.

    if (
      cleanTitle.length > MAX_TITLE ||
      description.length > MAX_DESCRIPTION
    ) {
      setError(
        "Title or description is too long."
      );
      return;
    }

    // Date validation.

    const startISO = toISO(start);
    const endISO = toISO(end);
    const todayValue = localDate();

    if (
      (start.date && start.date < todayValue) ||
      (end.date && end.date < todayValue)
    ) {
      setError(
        "Past calendar dates are not allowed."
      );
      return;
    }

    if (
      (start.date && !startISO) ||
      (end.date && !endISO)
    ) {
      setError(
        "Enter valid dates and times."
      );
      return;
    }

    if (
      start.date &&
      end.date &&
      end.date < start.date
    ) {
      setError(
        "End date cannot precede start date."
      );
      return;
    }

    if (
      startISO &&
      endISO &&
      endISO <= startISO
    ) {
      setError(
        "End time must be later than start time."
      );
      return;
    }

    // Publishing requires complete fields.

    if (status === "publicActive") {
      if (!stateCode || locationId === null) {
        setError("Please select a state and city or town.");
        return;
      }

      if (
        !cleanTitle ||
        !categoryID ||
        !cleanDescription ||
        !startISO ||
        !endISO ||
        !cleanLocation ||
        !displayedPhotoURL
      ) {
        setError(
          "Complete all required fields and select a photo before publishing."
        );
        return;
      }

      const validCategory = categories.some(
        (category) =>
          category.categoryID === categoryID
      );

      if (!validCategory) {
        setError(
          "Select a valid category."
        );
        return;
      }

      if (
        new Date(startISO).getTime() <=
        Date.now()
      ) {
        setError(
          "Published events must start in the future."
        );
        return;
      }
    }

    // Save.

    setSaving(true);

    try {
      const input = {
        eventTitle: cleanTitle || null,
        categoryID: categoryID || null,
        eventDescription:
          cleanDescription || null,
        eventStartTime: startISO,
        eventEndTime: endISO,
        eventLocation: cleanLocation || null,
        locationId,
        eventCost: Number(cost.trim() || 0),
        isFeatured: featured,
        status,
      };

      if (editEventID) {
        if (status !== "drafted") {
          throw new Error(
            "Save changes, then publish from Event Details."
          );
        }

        // Update, never insert another event.

        await updateMobileEvent(
          editEventID,
          input,
          photo,
          removeExistingImage
        );

        router.replace(returnPath);
      } else {
        await createEvent(input, photo);

        router.replace(
          "/events/my_events"
        );
      }
    } catch (saveError) {
      console.error("Event save failed:", saveError);
      setError(
        saveError && typeof saveError === "object" &&
          "message" in saveError && typeof saveError.message === "string"
          ? saveError.message
          : status === "publicActive" ? "Unable to publish event." : "Unable to save event."
      );
      // Recheck in case another device consumed or released a slot.
      if (status === "publicActive") void refreshEventUsage();
    } finally {
      setSaving(false);
    }
  }

  // --------------------------------------------------
  // Display Helpers
  // --------------------------------------------------

  const displayDate = (value: string) =>
    value
      ? new Date(
          `${value}T12:00:00`
        ).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "Select date";

  const displayTime = (
    value: EventDateTime
  ) =>
    `${value.hour}:${value.minute} ${value.period}`;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const minEnd = start.date
    ? new Date(
        `${start.date}T00:00:00`
      )
    : today;

  // --------------------------------------------------
  // Loading State
  // --------------------------------------------------

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator
          color={green}
          size="large"
        />
      </SafeAreaView>
    );
  }

  // --------------------------------------------------
  // Signed-Out State
  // --------------------------------------------------

  if (!signedIn) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.heading}>
          Sign in to manage events
        </Text>

        <Pressable
          style={styles.primary}
          onPress={() =>
            router.push(
              "/login_sign_up/login"
            )
          }
        >
          <Text style={styles.primaryText}>
            Log In
          </Text>
        </Pressable>

        {!!error && (
          <Text style={styles.error}>
            {error}
          </Text>
        )}
      </SafeAreaView>
    );
  }

  // --------------------------------------------------
  // Invalid / Unauthorized Edit
  // --------------------------------------------------

  if (isEditMode && !editLoaded) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.heading}>
          Unable to Edit Event
        </Text>

        <Text style={styles.error}>
          {error ||
            "Draft could not be loaded."}
        </Text>

        <Pressable
          onPress={() =>
            router.replace(
              "/events/my_events"
            )
          }
        >
          <Text style={styles.cancel}>
            Back to My Events
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  // --------------------------------------------------
  // Form
  // --------------------------------------------------

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>
          EVENT MANAGEMENT
        </Text>

        <Text style={styles.heading}>
          {isEditMode
            ? "Edit Event"
            : "Create an Event"}
        </Text>

        <Text style={styles.help}>
          {isEditMode
            ? "Update your draft and save changes."
            : "Save a draft or publish when ready."}
        </Text>

        {/* One allowance display and refresh control, at the top only. */}
        <View style={styles.allowanceCard}>
          <View style={styles.allowanceHeader}>
            <Text style={styles.allowanceTitle}>Monthly Event Allowance</Text>
            {eventUsage && <Text style={styles.packageBadge}>{eventUsage.packageName}</Text>}
          </View>

          {usageLoading ? (
            <ActivityIndicator color={green} accessibilityLabel="Checking allowance" />
          ) : eventUsage ? (
            <>
              <View style={styles.allowanceStats}>
                <Text style={styles.allowanceDetail}>
                  <Text style={styles.allowanceCount}>{eventUsage.used} / {eventUsage.limit}</Text> events published
                </Text>
                <Text style={styles.allowanceDetail}>Resets {allowanceResetDate} (UTC)</Text>
              </View>
              <View style={styles.allowanceTrack} accessible accessibilityLabel={`${eventUsage.used} of ${eventUsage.limit} events published`}>
                <View style={[styles.allowanceFill, {
                  width: `${eventUsage.limit > 0 ? Math.min(100, 100 * eventUsage.used / eventUsage.limit) : 100}%` as `${number}%`,
                }]} />
              </View>
              <Text style={styles.allowanceDetailNote}>Drafts and cancelled events do not count toward this publishing limit.</Text>
            </>
          ) : null}

          {!!publishBlockedReason && (
            <Text style={styles.allowanceWarning} accessibilityLiveRegion="polite">
              {publishBlockedReason}
            </Text>
          )}
          {!usageLoading && !!usageError && (
            <Text style={styles.allowanceWarning}>{usageError}</Text>
          )}
          <View style={styles.allowanceActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: saving || usageLoading, busy: usageLoading }}
              disabled={saving || usageLoading}
              onPress={() => void refreshEventUsage()}
              style={[styles.allowanceAction, (saving || usageLoading) && styles.disabledSaveButton]}
            >
              <Text style={styles.allowanceRetry}>{usageLoading ? "Checking..." : !eventUsage ? "Retry allowance check" : "Refresh allowance"}</Text>
            </Pressable>
            {!usageLoading && limitReached && (
              <Pressable accessibilityRole="button" disabled={saving || aiGenerating} onPress={() => router.push("/packages")} style={styles.allowanceAction}>
                <Text style={styles.allowanceRetry}>View plans</Text>
              </Pressable>
            )}
          </View>
        </View>

        <Pressable style={styles.primary} disabled={saving || aiGenerating} onPress={() => {
          if (!eventUsage) { setAiError("Unable to verify your subscription."); return; }
          if (!eventUsage.aiAssistedCreation) { router.push("/packages"); return; }
          setAiOpen(value => !value);
        }}>
          <Text style={styles.primaryText}>✦ Create with AI{eventUsage && !eventUsage.aiAssistedCreation ? " · Upgrade" : ""}</Text>
        </Pressable>
        {aiOpen && eventUsage?.aiAssistedCreation && (
          <View style={styles.aiCard}>
            <Text style={styles.label}>Describe your event</Text>
            <TextInput style={[styles.input, { minHeight: 100, textAlignVertical: "top" }]} multiline maxLength={2000} value={aiDescription} onChangeText={setAiDescription} editable={!aiGenerating} placeholder="A hiking meetup next Saturday at 10 AM..." />
            <Text>AI fills the form. Review all details before saving.</Text>
            <Pressable style={styles.primary} disabled={aiGenerating || saving} onPress={() => void generateEvent()}>
              <Text style={styles.primaryText}>{aiGenerating ? "Generating..." : "Generate Event"}</Text>
            </Pressable>
          </View>
        )}
        {!!aiError && <Text style={styles.error}>{aiError}</Text>}

        {/* Title */}

        <Text style={styles.label}>
          Event Title
        </Text>

        <TextInput
          style={styles.input}
          value={title}
          maxLength={MAX_TITLE}
          onChangeText={setTitle}
          placeholder="Enter event title"
          placeholderTextColor="#89938B"
          editable={!saving}
        />

        <Text style={styles.counter}>
          {title.length}/{MAX_TITLE}
        </Text>

        {/* Category */}

        <Text style={styles.label}>
          Category
        </Text>

        <Pressable
          style={styles.input}
          onPress={() =>
            setCategoryOpen(
              (previous) => !previous
            )
          }
        >
          <Text style={styles.inputText}>
            {categories.find(
              (item) =>
                item.categoryID === categoryID
            )?.categoryName ||
              "Select a category ▾"}
          </Text>
        </Pressable>

        {categoryOpen && (
          <View style={styles.options}>
            {categories.map((item) => (
              <Pressable
                key={item.categoryID}
                style={styles.option}
                onPress={() => {
                  setCategoryID(
                    item.categoryID
                  );
                  setCategoryOpen(false);
                }}
              >
                <Text style={styles.inputText}>
                  {item.categoryName}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* Cost */}

        <Text style={styles.label}>
          Event Cost ($)
        </Text>

        <TextInput
          style={styles.input}
          value={cost}
          onChangeText={setCost}
          keyboardType="decimal-pad"
          placeholder="0.00"
          placeholderTextColor="#89938B"
          editable={!saving}
        />

        <Text style={styles.help}>
          Enter 0 for free. Maximum: $
          {MAX_COST.toLocaleString("en-US", {
            minimumFractionDigits: 2,
          })}
        </Text>

        {/* Description */}

        <Text style={styles.label}>
          Event Description
        </Text>

        <TextInput
          style={[
            styles.input,
            styles.description,
          ]}
          multiline
          textAlignVertical="top"
          maxLength={MAX_DESCRIPTION}
          value={description}
          onChangeText={setDescription}
          placeholder="Describe your event..."
          placeholderTextColor="#89938B"
          editable={!saving}
        />

        <Text style={styles.counter}>
          {description.length}/{MAX_DESCRIPTION}
        </Text>

        {/* Dates */}

        <View style={styles.row}>
          <View style={styles.half}>
            <Text style={styles.label}>
              Start Date
            </Text>

            <Pressable
              style={styles.input}
              onPress={() =>
                openPicker("startDate")
              }
            >
              <Text style={styles.inputText}>
                {displayDate(start.date)}
              </Text>
            </Pressable>
          </View>

          <View style={styles.half}>
            <Text style={styles.label}>
              End Date
            </Text>

            <Pressable
              style={styles.input}
              onPress={() =>
                openPicker("endDate")
              }
            >
              <Text style={styles.inputText}>
                {displayDate(end.date)}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Times */}

        <View style={styles.row}>
          <View style={styles.half}>
            <Text style={styles.label}>
              Start Time
            </Text>

            <Pressable
              style={styles.input}
              onPress={() =>
                openPicker("startTime")
              }
            >
              <Text style={styles.inputText}>
                {displayTime(start)}
              </Text>
            </Pressable>
          </View>

          <View style={styles.half}>
            <Text style={styles.label}>
              End Time
            </Text>

            <Pressable
              style={styles.input}
              onPress={() =>
                openPicker("endTime")
              }
            >
              <Text style={styles.inputText}>
                {displayTime(end)}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Native Picker */}

        {picker && (
          <View style={styles.pickerPanel}>
            <DateTimePicker
              value={
                picker.startsWith("start")
                  ? dateFromValue(start)
                  : dateFromValue(end)
              }
              mode={
                picker.endsWith("Date")
                  ? "date"
                  : "time"
              }
              display={
                Platform.OS === "ios"
                  ? "spinner"
                  : "default"
              }
              minimumDate={
                picker === "startDate"
                  ? today
                  : picker === "endDate"
                    ? minEnd
                    : undefined
              }
              onChange={onPickerChange}
            />

            <Pressable
              style={styles.pickerDone}
              onPress={() =>
                setPicker(null)
              }
            >
              <Text style={styles.primaryText}>
                Done
              </Text>
            </Pressable>
          </View>
        )}

        {/* Event Area / Specific Address */}

        <View
          style={styles.eventAreaPicker}
          pointerEvents={saving || aiGenerating ? "none" : "auto"}
          accessibilityElementsHidden={saving || aiGenerating}
          importantForAccessibility={saving || aiGenerating ? "no-hide-descendants" : "auto"}
        >
          <LocationPicker
            key={areaPickerVersion}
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
              if (selected) setStateCode(selected.state_code);
            }}
          />
          <Text style={styles.eventAreaHelp}>
            Helps people discover events in their area.
          </Text>
        </View>

        <Text style={styles.label}>
          Event Address / Venue
        </Text>

        <AddressAutocomplete
          value={location}
          onChangeText={setLocation}
          disabled={saving || aiGenerating}
        />

        {/* ----------------------------------------
            Featured Post
        ---------------------------------------- */}

        <Text style={styles.label}>
          Featured Post?
        </Text>

        <View style={styles.featureBox}>
          <View style={{ flex: 1 }}>
            <Text style={styles.featureDescription}>Mark this event as featured.</Text>
            {eventUsage && <Text style={styles.featureAllowance}>{eventUsage.featuredUsed} / {eventUsage.featuredLimit} featured posts used</Text>}
            <Text style={styles.featureAllowance}>{featuredMessage}</Text>

          </View>

          <Switch
            value={featured}
            onValueChange={setFeatured}
            disabled={saving || usageLoading || (!canFeature && !featured)}
            trackColor={{
              false: "#CDD3C9",
              true: green,
            }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Featured Post"
          />
        </View>

        {/* ----------------------------------------
            Event Photo
        ---------------------------------------- */}

        <Text style={styles.label}>
          Event Photo
        </Text>

        <View style={styles.photoArea}>
          {displayedPhotoURL ? (
            <>
              {/* Selected Image Preview */}

              <Image
                source={{
                  uri: displayedPhotoURL,
                }}
                style={styles.preview}
                resizeMode="contain"
              />

              {/* Image Details */}

              <Text style={styles.photoDetails}>
                {photo
                  ? `${(photo.size / 1048576).toFixed(2)} MB · Cropped 16:9`
                  : "Current event photo"}
              </Text>

              {/* Photo Action Buttons */}

              <View style={styles.photoActions}>
                {/* Change Photo */}

                <Pressable
                  style={[
                    styles.photoAction,
                    styles.changePhotoButton,
                  ]}
                  disabled={saving}
                  onPress={() => void pickImage()}
                  accessibilityRole="button"
                >
                  <Text style={styles.changePhotoText}>
                    Change Photo
                  </Text>
                </Pressable>

                {/* Crop Photo */}

                <Pressable
                  style={[
                    styles.photoAction,
                    styles.cropPhotoButton,
                    (saving || !originalPhoto) &&
                      styles.disabledPhotoButton,
                  ]}
                  disabled={saving || !originalPhoto}
                  onPress={() => {
                    if (originalPhoto) {
                      setPhotoToCrop(originalPhoto);
                    }
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.cropPhotoText}>
                    Crop
                  </Text>
                </Pressable>

                {/* Remove Photo */}

                <Pressable
                  style={[
                    styles.photoAction,
                    styles.removePhotoButton,
                  ]}
                  disabled={saving}
                  onPress={removePhoto}
                  accessibilityRole="button"
                >
                  <Text style={styles.removePhotoText}>
                    Remove
                  </Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              {/* Empty Upload State */}

              <Text style={styles.uploadIcon}>
                +
              </Text>

              <Text style={styles.uploadTitle}>
                Upload an Event Photo
              </Text>

              <Text style={styles.uploadHelp}>
                JPG, PNG, or WebP. Maximum 5 MB.
              </Text>

              <Pressable
                style={[
                  styles.photoAction,
                  styles.changePhotoButton,
                ]}
                disabled={saving}
                onPress={() => void pickImage()}
                accessibilityRole="button"
              >
                <Text style={styles.changePhotoText}>
                  Choose Photo
                </Text>
              </Pressable>
            </>
          )}
        </View>

        {/* Error */}

        {!!error && (
          <Text
            accessibilityRole="alert"
            style={styles.error}
          >
            {error}
          </Text>
        )}

        {/* Save Buttons: no duplicate allowance panel here. */}
        <View style={[styles.row, styles.saveActions]}>
          {isEditMode ? (
            <Pressable
              style={[styles.primary, styles.half, draftSaveDisabled && styles.disabledSaveButton]}
              disabled={draftSaveDisabled}
              accessibilityRole="button"
              accessibilityState={{ disabled: draftSaveDisabled, busy: saving }}
              onPress={() => void save("drafted")}
            >
              <Text style={styles.primaryText}>{saving ? "Saving..." : "Save Changes"}</Text>
            </Pressable>
          ) : (
            <>
              <Pressable
                style={[styles.draft, styles.half, draftSaveDisabled && styles.disabledSaveButton]}
                disabled={draftSaveDisabled}
                accessibilityRole="button"
                accessibilityState={{ disabled: draftSaveDisabled, busy: saving }}
                onPress={() => void save("drafted")}
              >
                <Text style={styles.draftText}>{saving ? "Saving..." : "Save as Draft"}</Text>
              </Pressable>

              <Pressable
                style={[styles.primary, styles.half, publishDisabled && styles.disabledSaveButton]}
                disabled={publishDisabled}
                accessibilityRole="button"
                accessibilityState={{ disabled: publishDisabled, busy: saving || usageLoading || aiGenerating }}
                accessibilityHint={publicationBlocked ? publishBlockedReason : undefined}
                onPress={() => void save("publicActive")}
              >
                <Text style={styles.primaryText}>{publishButtonLabel}</Text>
              </Pressable>
            </>
          )}
        </View>

        <Pressable
          style={styles.primary}
          disabled={saving || aiGenerating}
          onPress={() =>
            router.replace(returnPath)
          }
        >
          <Text style={styles.primaryText}>
            Back to My Events
          </Text>
        </Pressable>
      </ScrollView>

      {/* Image Cropper Modal */}

      {!!photoToCrop && (
        <EventImageCropper
          image={{
            uri: photoToCrop.uri,
            width: photoToCrop.width,
            height: photoToCrop.height,
          }}
          onApply={handleApplyCrop}
          onCancel={() =>
            setPhotoToCrop(null)
          }
        />
      )}
    </SafeAreaView>
  );
}

// --------------------------------------------------
// Styles
// --------------------------------------------------

const styles = StyleSheet.create({
  eventAreaPicker: { marginTop: 20 },
  eventAreaHelp: { color: "#63715F", fontSize: 12, lineHeight: 18, marginTop: 8 },
  aiCard: { padding: 14, borderRadius: 12, backgroundColor: "#eef4ed", gap: 10 },
  allowanceCard: {
    backgroundColor: "#F7FAF7",
    borderColor: "#DCE7DF",
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginTop: 16,
    marginBottom: 20,
  },
  allowanceHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  allowanceTitle: { fontSize: 14, fontWeight: "700", color: "#1F2E22", flexShrink: 1 },
  packageBadge: { backgroundColor: "#E3EEE6", color: "#28563B", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, fontSize: 12, fontWeight: "700" },
  allowanceStats: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 },
  allowanceDetail: { color: "#637568", fontSize: 12 },
  allowanceCount: { color: "#244B32", fontSize: 19, fontWeight: "700" },
  allowanceTrack: { height: 7, borderRadius: 20, overflow: "hidden", backgroundColor: "#E1E9E2" },
  allowanceFill: { height: "100%", borderRadius: 20, backgroundColor: "#438B61" },
  allowanceWarning: { color: "#9C5A27", fontSize: 12, lineHeight: 18, marginTop: 10 },
  allowanceDetailNote: { color: "#637568", fontSize: 12, lineHeight: 18, marginTop: 10 },
  allowanceActions: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 4 },
  allowanceAction: { minHeight: 44, justifyContent: "center" },
  allowanceRetry: { color: green, fontSize: 12, fontWeight: "700" },
  disabledSaveButton: { opacity: 0.45 },
  screen: {
    flex: 1,
    backgroundColor: "#F6F7F3",
  },
  content: {
    padding: 20,
    paddingBottom: 80,
  },
  center: {
    flex: 1,
    backgroundColor: "#F6F7F3",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 14,
  },
  eyebrow: {
    color: "#5D7C57",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  heading: {
    color: "#1F2E22",
    fontSize: 30,
    fontWeight: "800",
    marginBottom: 12,
  },
  help: {
    color: "#63715F",
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 14,
  },
  label: {
    color: "#1F2E22",
    fontSize: 14,
    fontWeight: "700",
    marginTop: 20,
    marginBottom: 8,
  },
  input: {
    minHeight: 54,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CFD6CB",
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 13,
    fontSize: 15,
    color: "#1F2E22",
    justifyContent: "center",
  },
  inputText: {
    color: "#1F2E22",
    fontSize: 15,
  },
  description: {
    minHeight: 150,
    paddingTop: 15,
  },
  counter: {
    fontSize: 12,
    color: "#758174",
    textAlign: "right",
    marginTop: 5,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginTop: 8,
  },
  half: {
    flex: 1,
    minWidth: 0,
  },
  options: {
    backgroundColor: "#FFFFFF",
    borderColor: "#CFD6CB",
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  option: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#EDF0EA",
  },
  pickerPanel: {
    backgroundColor: "#FFFFFF",
    padding: 12,
    borderRadius: 12,
    marginTop: 10,
  },
  pickerDone: {
    alignItems: "center",
    padding: 12,
    borderRadius: 10,
    backgroundColor: green,
  },
  
    // --------------------------------------------------
    // Featured Post
    // --------------------------------------------------

    featureBox: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",

      minHeight: 62,
      paddingHorizontal: 16,
      paddingVertical: 10,

      backgroundColor: "#FAFBF8",
      borderWidth: 1,
      borderColor: "#D7DED2",
      borderRadius: 12,

      marginBottom: 0,
      gap: 12,
    },

    featureAllowance: { fontSize: 12, fontWeight: "600", color: "#63715F", marginTop: 4 },
    featureDescription: {
      color: "#63715F",
      fontSize: 14,
      lineHeight: 20,
    },

    // --------------------------------------------------
  // Event Photo Upload
  // --------------------------------------------------

  photoArea: {
    width: "100%",
    minHeight: 200,

    padding: 18,

    backgroundColor: "#FAFBF8",

    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#CFD6CB",
    borderRadius: 16,

    alignItems: "center",
    justifyContent: "center",

    marginBottom: 20,
  },

  // --------------------------------------------------
  // Image Preview
  // --------------------------------------------------

  preview: {
    width: "100%",
    aspectRatio: 16 / 9,

    borderRadius: 12,
    backgroundColor: "#EEF1EA",
  },

  // --------------------------------------------------
  // Image Details
  // --------------------------------------------------

  photoDetails: {
    marginTop: 12,
    marginBottom: 18,

    color: "#63715F",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },

  // --------------------------------------------------
  // Photo Action Container
  // --------------------------------------------------

  photoActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",

    width: "100%",
    gap: 8,
  },

  // --------------------------------------------------
  // Shared Photo Button Styling
  // --------------------------------------------------

  photoAction: {
    minHeight: 44,

    paddingHorizontal: 14,
    paddingVertical: 10,

    borderWidth: 1,
    borderRadius: 10,

    alignItems: "center",
    justifyContent: "center",
  },

  // --------------------------------------------------
  // Change Photo
  // --------------------------------------------------

  changePhotoButton: {
    backgroundColor: "#4C7A45",
    borderColor: "#4C7A45",
  },

  changePhotoText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },

  // --------------------------------------------------
  // Crop Photo
  // --------------------------------------------------

  cropPhotoButton: {
    backgroundColor: "#E7F4F2",
    borderColor: "#8CC5BF",
  },

  cropPhotoText: {
    color: "#207E75",
    fontSize: 13,
    fontWeight: "700",
  },

  // --------------------------------------------------
  // Remove Photo
  // --------------------------------------------------

  removePhotoButton: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E0C9C5",
  },

  removePhotoText: {
    color: "#B42318",
    fontSize: 13,
    fontWeight: "700",
  },

  saveActions: {
    marginTop: 8,
    alignItems: "stretch",
  },

  // --------------------------------------------------
  // Disabled Button
  // --------------------------------------------------

  disabledPhotoButton: {
    opacity: 0.5,
  },

  // --------------------------------------------------
  // Empty Upload State
  // --------------------------------------------------

  uploadIcon: {
    color: "#4C7A45",
    fontSize: 36,
    fontWeight: "400",
    marginBottom: 8,
  },

  uploadTitle: {
    color: "#1F2E22",
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 6,
  },

  uploadHelp: {
    color: "#63715F",
    fontSize: 13,
    textAlign: "center",
    marginBottom: 18,
  },

  primary: {
    backgroundColor: green,
    borderRadius: 12,
    padding: 15,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
  draft: {
    backgroundColor: "#E5EADF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#B8C9B2",
    padding: 15,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
  },
  draftText: {
    color: "#2F5B35",
    fontWeight: "700",
    fontSize: 14,
    textAlign: "center",
  },
  cancel: {
    color: green,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 24,
    padding: 10,
  },
  error: {
    color: "#B42318",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 16,
  },

});