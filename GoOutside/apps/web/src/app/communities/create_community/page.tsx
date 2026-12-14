
"use client";

// ==================================================
// Imports
// ==================================================

// React
import {
  Suspense,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

// Next.js
import Link from "next/link";
import {
  useRouter,
  useSearchParams,
} from "next/navigation";

// Supabase
import { getSupabaseClient } from "../../../lib/supabase/client";

// Components
import ImageCropper from "../../../components/common/ImageCropper";
import LocationPicker from "../../../components/common/LocationPicker";

// Types
import type {
  LocationOption,
} from "../../../components/common/LocationPicker";

// Styles
import styles from "./CreateCommunity.module.css";

// ==================================================
// Constants
// ==================================================

const MAX_TITLE_LENGTH = 150;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

const COMMUNITY_IMAGE_BUCKET = "communities";

// ==================================================
// Types
// ==================================================

type CategoryOption = {
  categoryID: string;
  categoryName: string;
};

type Visibility = "public" | "private";

type PrivateAccess = "invite" | "request";

type SaveAction = "drafted" | "publicActive";

// Read the same active subscription used by event creation.
async function getCommunityPlan(userID: string): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("UserPackage")
    .select("Package(packageName)")
    .eq("userID", userID)
    .eq("active", true)
    .maybeSingle();

  if (error) throw error;
  const pkg = Array.isArray(data?.Package) ? data.Package[0] : data?.Package;
  return pkg?.packageName?.trim().toLowerCase() ?? "";
}

function communityPlanRestriction(
  plan: string | null,
  visibility: Visibility,
  original: { status: SaveAction; accessType: Visibility } | null,
  nextStatus: SaveAction
): string {
  const creatingOrPublishing = !original ||
    (original.status !== "publicActive" && nextStatus === "publicActive");
  const requiresBusiness = visibility === "private" &&
    (creatingOrPublishing || original?.accessType !== "private");

  if (plan === null && (creatingOrPublishing || requiresBusiness)) {
    return "Unable to verify your subscription. Refresh the page to try again.";
  }
  if (creatingOrPublishing && plan !== "pro" && plan !== "business") {
    return "Community creation and publication require a Pro or Business plan.";
  }
  if (requiresBusiness && plan !== "business") {
    return "Private communities require a Business plan.";
  }
  return "";
}

type CommunityEditRecord = {
  communityID: string;
  ownerID: string;
  communityTitle: string | null;
  communityDescription: string | null;
  categoryID: string | null;
  stateCode: string | null;
  locationID: number | null;
  communityImageURL: string | null;
  accessType: Visibility;
  allowJoinRequests: boolean;
  allowInviteCodes: boolean;
  status: SaveAction;
};

// ==================================================
// Component
// ==================================================

function CreateCommunityContent() {
  // --------------------------------------------------
  // Navigation
  // --------------------------------------------------

  const router = useRouter();
  const searchParams = useSearchParams();

  const editCommunityID = searchParams.get("edit");
  const isEditing = !!editCommunityID;

  const from =
  searchParams.get("from") === "all_communities"
    ? "all_communities"
    : "my_communities";

  const detailsHref = editCommunityID
  ? `/communities/${editCommunityID}?from=${from}`
  : "/communities/my_communities";

  // ==================================================
  // Community Information
  // ==================================================

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryID, setCategoryID] = useState("");

  // ==================================================
  // Location
  // ==================================================

  const [stateCode, setStateCode] = useState("");

  const [locationID, setLocationID] =
    useState<number | null>(null);

  const [locationName, setLocationName] =
    useState("");

  // ==================================================
  // Visibility
  // ==================================================

  const [visibility, setVisibility] =
    useState<Visibility>("public");

  const [privateAccess, setPrivateAccess] =
    useState<PrivateAccess>("invite");

  // ==================================================
  // Community Image
  // ==================================================

  const [photo, setPhoto] =
    useState<File | null>(null);

  const [photoToCrop, setPhotoToCrop] =
    useState<File | null>(null);

  const [photoPreview, setPhotoPreview] =
    useState("");

  const [existingImageURL, setExistingImageURL] =
    useState("");

  const [removeExistingImage, setRemoveExistingImage] =
    useState(false);

  // ==================================================
  // Categories
  // ==================================================

  const [categories, setCategories] =
    useState<CategoryOption[]>([]);

  const [categoriesLoading, setCategoriesLoading] =
    useState(true);

  // ==================================================
  // Edit Mode
  // ==================================================

  const [originalStatus, setOriginalStatus] =
    useState<SaveAction | null>(null);

  const isPublishedEdit =
    isEditing && originalStatus === "publicActive";

  // ==================================================
  // Page State
  // ==================================================

  const [loading, setLoading] = useState(true);

  const [savingAction, setSavingAction] =
    useState<SaveAction | null>(null);

  const [error, setError] = useState("");

  const saving = savingAction !== null;

  const [plan, setPlan] = useState<string | null>(null);
  const [planError, setPlanError] = useState("");
  const [originalVisibility, setOriginalVisibility] = useState<Visibility | null>(null);
  const originalCommunity = isEditing && originalStatus && originalVisibility
    ? { status: originalStatus, accessType: originalVisibility }
    : null;
  const editUnavailable = isEditing && !originalCommunity;
  const canSelectPrivate = plan === "business" || originalVisibility === "private";
  const draftRestriction = communityPlanRestriction(plan, visibility, originalCommunity, "drafted");
  const publishRestriction = communityPlanRestriction(plan, visibility, originalCommunity, "publicActive");
  const creationBlocked = !isEditing && !!draftRestriction;
  const planMessage = planError || draftRestriction || publishRestriction;


  // ==================================================
  // Unsaved Changes Tracking
  // ==================================================

  const [showLeaveConfirm, setShowLeaveConfirm] =
    useState(false);

  const initialFormRef = useRef<string | null>(null);

  // Take a snapshot of all editable fields.
  const currentForm = JSON.stringify({
    title,
    description,
    categoryID,
    stateCode,
    locationID,
    locationName,
    visibility,
    privateAccess,
  });

  // Capture the original values after the form loads.
  // This works for both creating and editing.
  useEffect(() => {
    if (!loading && initialFormRef.current === null && !error) {
      initialFormRef.current = currentForm;
    }
  }, [loading, currentForm, error]);

  const hasUnsavedChanges =
    initialFormRef.current !== null &&
    (
      currentForm !== initialFormRef.current ||
      photo !== null ||
      (removeExistingImage && !!existingImageURL)
    );

  // ==================================================
  // Go Back
  // ==================================================

  function handleGoBack(
    event: React.MouseEvent<HTMLAnchorElement>
  ) {
    if (saving) {
      event.preventDefault();
      return;
    }

    if (hasUnsavedChanges) {
      event.preventDefault();
      setShowLeaveConfirm(true);
    }
  }

  function handleDiscardChanges() {
    setShowLeaveConfirm(false);
    router.push(detailsHref);
  }

  // ==================================================
  // Load User, Categories, and Existing Community
  // ==================================================

  useEffect(() => {
    let active = true;

    async function load() {
      const supabase = getSupabaseClient();

      setLoading(true);
      setCategoriesLoading(true);
      setError("");
      setPlan(null);
      setPlanError("");
      setOriginalStatus(null);
      setOriginalVisibility(null);

      try {
        // ----------------------------------------
        // Authenticate User
        // ----------------------------------------

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) {
          throw authError;
        }

        if (!user) {
          throw new Error(
            "You must be signed in to create or edit a community."
          );
        }

        try {
          const currentPlan = await getCommunityPlan(user.id);
          if (!active) return;
          setPlan(currentPlan);
        } catch (subscriptionError) {
          if (!active) return;
          console.error("Unable to verify community creation access:", subscriptionError);
          setPlanError("Unable to verify your subscription. Refresh the page to try again.");
        }

        // ----------------------------------------
        // Load Categories
        // ----------------------------------------

        const {
          data: categoryData,
          error: categoryError,
        } = await supabase
          .from("Category")
          .select("categoryID, categoryName")
          .order("categoryName");

        if (categoryError) {
          throw categoryError;
        }

        if (!active) return;

        setCategories(categoryData ?? []);
        setCategoriesLoading(false);

        // ----------------------------------------
        // New Community
        // ----------------------------------------

        if (!editCommunityID) {
          setOriginalStatus(null);
          return;
        }

        // ----------------------------------------
        // Load Community Being Edited
        // ----------------------------------------

        const {
          data: communityData,
          error: communityError,
        } = await supabase
          .from("Community")
          .select("*")
          .eq("communityID", editCommunityID)
          .eq("ownerID", user.id)
          .maybeSingle();

        if (communityError) {
          throw communityError;
        }

        if (!communityData) {
          throw new Error(
            "Community not found or you do not have permission to edit it."
          );
        }

        if (!active) return;

        const community =
          communityData as CommunityEditRecord;

        // ----------------------------------------
        // Existing Community Information
        // ----------------------------------------

        setTitle(community.communityTitle ?? "");

        setDescription(
          community.communityDescription ?? ""
        );

        setCategoryID(community.categoryID ?? "");

        // ----------------------------------------
        // Existing Location
        // ----------------------------------------

        setStateCode(community.stateCode ?? "");
        setLocationID(community.locationID ?? null);
        setLocationName("");

        // ----------------------------------------
        // Existing Visibility
        // ----------------------------------------

        setOriginalVisibility(community.accessType === "private" ? "private" : "public");
        setVisibility(
          community.accessType === "private"
            ? "private"
            : "public"
        );

        setPrivateAccess(
          community.allowJoinRequests
            ? "request"
            : "invite"
        );

        // ----------------------------------------
        // Existing Image
        // ----------------------------------------

        setPhoto(null);
        setPhotoToCrop(null);

        setExistingImageURL(
          community.communityImageURL ?? ""
        );

        setRemoveExistingImage(false);

        // ----------------------------------------
        // Existing Status
        // ----------------------------------------

        setOriginalStatus(
          community.status === "publicActive"
            ? "publicActive"
            : "drafted"
        );

        // ----------------------------------------
        // Load Existing City Name
        // ----------------------------------------

        if (community.locationID != null) {
          const {
            data: locationData,
            error: locationError,
          } = await supabase
            .from("Location")
            .select("locationName")
            .eq("id", community.locationID)
            .maybeSingle();

          if (locationError) {
            throw locationError;
          }

          if (!active) return;

          setLocationName(
            locationData?.locationName ?? ""
          );
        }
      } catch (loadError) {
        if (!active) return;

        console.error(
          "Unable to load community form:",
          loadError
        );

        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load community form."
        );
      } finally {
        if (active) {
          setCategoriesLoading(false);
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [editCommunityID]);

  // ==================================================
  // Community Image Preview
  // ==================================================

  useEffect(() => {
    // ----------------------------------------
    // Existing Image
    // ----------------------------------------

    if (!photo) {
      setPhotoPreview(
        removeExistingImage
          ? ""
          : existingImageURL
      );

      return;
    }

    // ----------------------------------------
    // Newly Selected Image
    // ----------------------------------------

    const url = URL.createObjectURL(photo);

    setPhotoPreview(url);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [
    photo,
    existingImageURL,
    removeExistingImage,
  ]);

  // ==================================================
  // Image Handlers
  // ==================================================

  // --------------------------------------------------
  // Select Photo
  // --------------------------------------------------

  function handlePhotoChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setError(
        "Community images must be 10 MB or smaller."
      );
      return;
    }

    setError("");
    setPhotoToCrop(file);
  }

  // --------------------------------------------------
  // Apply Crop
  // --------------------------------------------------

  function handleApplyCrop(croppedFile: File) {
    setPhoto(croppedFile);
    setPhotoToCrop(null);

    setRemoveExistingImage(false);
    setError("");
  }

  // --------------------------------------------------
  // Remove Photo
  // --------------------------------------------------

  function handleRemovePhoto() {
    setPhoto(null);
    setPhotoToCrop(null);
    setPhotoPreview("");

    setRemoveExistingImage(true);
  }

  // ==================================================
  // Location Handlers
  // ==================================================

  // --------------------------------------------------
  // Change State
  // --------------------------------------------------

  function handleStateChange(code: string) {
    setStateCode(code);

    setLocationID(null);
    setLocationName("");
  }

  // --------------------------------------------------
  // Select City
  // --------------------------------------------------

  function handleLocationSelect(
    location: LocationOption | null
  ) {
    setLocationID(location?.id ?? null);
    setLocationName(location?.name ?? "");
  }

  // ==================================================
  // Visibility Handlers
  // ==================================================

  function handleVisibilityChange(
    value: Visibility
  ) {
    if (value === "private" && !canSelectPrivate) return;
    setVisibility(value);

    if (value === "public") {
      setPrivateAccess("invite");
    }
  }

  // ==================================================
  // Save Community
  // ==================================================

  async function handleSave(action: SaveAction) {
    if (saving || loading || photoToCrop || editUnavailable) {
      return;
    }

    setError("");

    // --------------------------------------------------
    // Clean Values
    // --------------------------------------------------

    const cleanTitle = title.trim();
    const cleanDescription = description.trim();


    // --------------------------------------------------
    // Title Validation
    // --------------------------------------------------

    if (!cleanTitle) {
      setError("Community title is required.");
      return;
    }

    if (cleanTitle.length > MAX_TITLE_LENGTH) {
      setError(
        "Community title cannot exceed 150 characters."
      );
      return;
    }

    // --------------------------------------------------
    // Description Length Validation
    // --------------------------------------------------

    if (
      cleanDescription.length >
      MAX_DESCRIPTION_LENGTH
    ) {
      setError(
        "Community description cannot exceed 2000 characters."
      );
      return;
    }

    // --------------------------------------------------
    // Determine Next Status
    // --------------------------------------------------

    // Published communities must remain published.

    const nextStatus: SaveAction =
      originalStatus === "publicActive"
        ? "publicActive"
        : action;

    // --------------------------------------------------
    // Publishing Validation
    // --------------------------------------------------

    const restriction = communityPlanRestriction(plan, visibility, originalCommunity, nextStatus);
    if (restriction) {
      setError(restriction);
      return;
    }

    if (nextStatus === "publicActive") {
      if (!categoryID) {
        setError("Please select a category.");
        return;
      }

      if (!cleanDescription) {
        setError(
          "Community description is required."
        );
        return;
      }

      if (!stateCode) {
        setError("Please select a state.");
        return;
      }
    }

    // --------------------------------------------------
    // Visibility Settings
    // --------------------------------------------------

    const isPublic = visibility === "public";

    const allowJoinRequests =
      !isPublic && privateAccess === "request";

    const allowInviteCodes =
      !isPublic && privateAccess === "invite";

    // --------------------------------------------------
    // Begin Save
    // --------------------------------------------------

    setSavingAction(nextStatus);

    const supabase = getSupabaseClient();

    let uploadedImagePath: string | null = null;

    try {
      // ----------------------------------------
      // Authenticate User
      // ----------------------------------------

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      if (!user) {
        throw new Error(
          "You must be signed in to save a community."
        );
      }

      

      // ----------------------------------------
      // Community ID
      // ----------------------------------------

      // Reuse the ID when editing.
      // Generate a new ID only when creating.

      const communityID =
        editCommunityID ?? crypto.randomUUID();

      // ----------------------------------------
      // Existing Community Validation
      // ----------------------------------------

      let currentStatus: SaveAction | null = null;
      let currentCommunity: { status: SaveAction; accessType: Visibility } | null = null;

      if (isEditing) {
        const {
          data: existingCommunity,
          error: lookupError,
        } = await supabase
          .from("Community")
          .select("communityID, status, accessType")
          .eq("communityID", communityID)
          .eq("ownerID", user.id)
          .maybeSingle();

        if (lookupError) {
          throw lookupError;
        }

        if (!existingCommunity) {
          throw new Error(
            "Community not found or you do not have permission to edit it."
          );
        }

        currentStatus =
          existingCommunity.status as SaveAction;
        currentCommunity = {
          status: currentStatus,
          accessType: existingCommunity.accessType === "private" ? "private" : "public",
        };

        if (
          currentStatus === "publicActive" &&
          nextStatus !== "publicActive"
        ) {
          throw new Error(
            "Published communities cannot be unpublished."
          );
        }
      }

      // Recheck before uploading or writing; the database trigger is authoritative.
      let latestPlan: string | null = null;
      try {
        latestPlan = await getCommunityPlan(user.id);
        setPlan(latestPlan);
        setPlanError("");
      } catch (subscriptionError) {
        console.error("Unable to verify subscription:", subscriptionError);
        setPlan(null);
        setPlanError("Unable to verify your subscription. Refresh the page to try again.");
      }
      const latestRestriction = communityPlanRestriction(latestPlan, visibility, currentCommunity, nextStatus);
      if (latestRestriction) throw new Error(latestRestriction);

      // ----------------------------------------
      // Determine Community Image
      // ----------------------------------------

      let communityImageURL: string | null =
        isEditing && !removeExistingImage
          ? existingImageURL || null
          : null;

      // ----------------------------------------
      // Upload New Image
      // ----------------------------------------

      if (photo) {
        // Use a unique filename to avoid overwriting
        // the original image before saving succeeds.

        const imagePath =
          `${user.id}/${communityID}/${crypto.randomUUID()}.jpg`;

        const {
          error: uploadError,
        } = await supabase.storage
          .from(COMMUNITY_IMAGE_BUCKET)
          .upload(imagePath, photo, {
            contentType: "image/jpeg",
            upsert: false,
          });

        if (uploadError) {
          throw uploadError;
        }

        uploadedImagePath = imagePath;

        const {
          data: publicURLData,
        } = supabase.storage
          .from(COMMUNITY_IMAGE_BUCKET)
          .getPublicUrl(imagePath);

        communityImageURL =
          publicURLData.publicUrl;
      }

      // ----------------------------------------
      // Community Data
      // ----------------------------------------

      const communityFields = {
        communityTitle: cleanTitle,

        communityDescription:
          cleanDescription || null,

        categoryID: categoryID || null,

        stateCode: stateCode || null,

        locationID,

        communityImageURL,

        accessType: visibility,

        allowJoinRequests,

        allowInviteCodes,

        status: nextStatus,
      };

      // ----------------------------------------
      // Update Existing Community
      // ----------------------------------------

      if (isEditing) {
        const {
        data: updatedCommunity,
        error: updateError,
        } = await supabase
          .from("Community")
          .update(communityFields)
          .eq("communityID", communityID)
          .eq("ownerID", user.id)
          .select("communityID, status")
          .maybeSingle();

        if (updateError) {
          throw updateError;
        }

        if (!updatedCommunity) {
          throw new Error(
            "No community was updated. Check the Community UPDATE and SELECT policies in Supabase."
          );
        }
      } else {
        // ----------------------------------------
        // Create New Community
        // ----------------------------------------

        const {
          error: createError,
        } = await supabase
          .from("Community")
          .insert({
            communityID,
            ownerID: user.id,
            ...communityFields,
          });

        if (createError) {
          throw createError;
        }
      }

      // ----------------------------------------
      // Redirect to Community Details
      // ----------------------------------------

      router.replace(
        `/communities/${communityID}?from=${from}`
      );

      router.refresh();
    } catch (saveError) {
      // --------------------------------------------------
      // Clean Up Newly Uploaded Image on Failure
      // --------------------------------------------------

      if (uploadedImagePath) {
        const { error: cleanupError } =
          await supabase.storage
            .from(COMMUNITY_IMAGE_BUCKET)
            .remove([uploadedImagePath]);

        if (cleanupError) {
          console.error(
            "Unable to clean up uploaded image:",
            cleanupError
          );
        }
      }

      // --------------------------------------------------
      // Extract Supabase Error Details
      // --------------------------------------------------

      const details =
        saveError !== null &&
        typeof saveError === "object"
          ? (saveError as {
              message?: string;
              details?: string;
              hint?: string;
              code?: string;
            })
          : null;

      console.error("Community save failed:", {
        message: details?.message,
        details: details?.details,
        hint: details?.hint,
        code: details?.code,
        originalError: saveError,
      });

      // --------------------------------------------------
      // Display Actual Error
      // --------------------------------------------------

      setError(
        details?.message ||
          (typeof saveError === "string"
            ? saveError
            : "Unable to save community.")
      );
    } finally {
      setSavingAction(null);
    }
  }


  // ==================================================
  // Render
  // ==================================================

  return (
    <main className={styles.page}>
      <div className={styles.card}>

        {/* ========================================
            Page Header
        ======================================== */}

        <div className={styles.topRow}>
          <div className={styles.headerContent}>
            <p className={styles.eyebrow}>
              GO OUTSIDE
            </p>

            <h1 className={styles.title}>
              {isEditing
                ? "Edit Community"
                : "Create a Community"}
            </h1>

            <p className={styles.subtitle}>
              {isEditing
                ? "Update your community's information and settings."
                : "Bring people together around shared interests, activities, and experiences."}
            </p>
          </div>

          <Link
            href={detailsHref}
            className={styles.backLink}
            onClick={handleGoBack}
            aria-disabled={saving}
          >
            ← Go Back
          </Link>
        </div>

        {/* ========================================
            Community Form
        ======================================== */}

        {!loading && planMessage && (
          <div className={styles.error} role="status">
            {planMessage}
          </div>
        )}

        <form
          className={styles.form}
          onSubmit={(
            event: FormEvent<HTMLFormElement>
          ) => {
            event.preventDefault();
            void handleSave("publicActive");
          }}
        >

          <fieldset disabled={loading || saving || creationBlocked || editUnavailable}
            style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: "contents" }}>
          {/* ========================================
              Row 1: Title / Category
          ======================================== */}

          <div className={styles.twoColumns}>

            {/* Community Title */}

            <div className={styles.field}>
              <label
                className={styles.label}
                htmlFor="communityTitle"
              >
                Community Title{" "}
                <span className={styles.required}>
                  *
                </span>
              </label>

              <input
                id="communityTitle"
                className={styles.input}
                type="text"
                value={title}
                onChange={(event) =>
                  setTitle(event.target.value)
                }
                maxLength={MAX_TITLE_LENGTH}
                placeholder="Enter community name"
                disabled={loading || saving}
              />

              <div className={styles.fieldFooter}>
                <span>
                  Name your community.
                </span>

                <span>
                  {title.length}/{MAX_TITLE_LENGTH}
                </span>
              </div>
            </div>

            {/* Category */}

            <div className={styles.field}>
              <label
                className={styles.label}
                htmlFor="communityCategory"
              >
                Category{" "}
                <span className={styles.required}>
                  *
                </span>
              </label>

              <select
                id="communityCategory"
                className={styles.select}
                value={categoryID}
                onChange={(event) =>
                  setCategoryID(event.target.value)
                }
                disabled={
                  categoriesLoading ||
                  loading ||
                  saving
                }
              >
                <option value="">
                  {categoriesLoading
                    ? "Loading categories..."
                    : "Select a category"}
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

              <p className={styles.helpText}>
                Choose the best category.
              </p>
            </div>
          </div>

          {/* ========================================
              Community Description
          ======================================== */}

          <div className={styles.field}>
            <label
              className={styles.label}
              htmlFor="communityDescription"
            >
              Community Description{" "}
              <span className={styles.required}>
                *
              </span>
            </label>

            <textarea
              id="communityDescription"
              className={styles.textarea}
              value={description}
              onChange={(event) =>
                setDescription(event.target.value)
              }
              maxLength={MAX_DESCRIPTION_LENGTH}
              rows={4}
              placeholder="Describe your community, its purpose, and what members can expect..."
              disabled={loading || saving}
            />

            <div className={styles.fieldFooter}>
              <span>
                Tell people what your community is about.
              </span>

              <span>
                {description.length}/
                {MAX_DESCRIPTION_LENGTH}
              </span>
            </div>
          </div>

          {/* ========================================
              Community Location
          ======================================== */}

          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                Community Location
              </h2>

              <p className={styles.sectionDescription}>
                Select a state. City or town is optional
                for statewide communities.
              </p>
            </div>

            <div className={styles.locationContainer}>
              {!loading && (
                <LocationPicker
                  idPrefix="community"
                  stateCode={stateCode}
                  locationId={locationID}
                  locationName={locationName}
                  onStateChange={handleStateChange}
                  onSelect={handleLocationSelect}
                />
              )}
            </div>
          </section>

          {/* ========================================
              Community Image
          ======================================== */}

          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                Community Image
              </h2>

              <p className={styles.sectionDescription}>
                Upload an image that represents your
                community. Images are cropped to 16:9.
              </p>
            </div>

            <div className={styles.uploadBox}>
              {photoPreview ? (

                // ------------------------------------
                // Image Preview
                // ------------------------------------

                <div className={styles.imagePreview}>
                  <img
                    src={photoPreview}
                    alt="Community image preview"
                    className={styles.previewImage}
                  />

                  <div className={styles.imageActions}>
                    <label
                      className={styles.changeImageButton}
                    >
                      Change Photo

                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        disabled={loading || saving}
                        className={styles.hiddenInput}
                      />
                    </label>

                    <button
                      type="button"
                      className={styles.removeImageButton}
                      onClick={handleRemovePhoto}
                      disabled={loading || saving}
                    >
                      Remove Photo
                    </button>
                  </div>
                </div>
              ) : (

                // ------------------------------------
                // Upload Placeholder
                // ------------------------------------

                <label className={styles.uploadLabel}>
                  <span className={styles.uploadIcon}>
                    +
                  </span>

                  <strong>
                    Upload Community Photo
                  </strong>

                  <span>
                    Select an image to upload and crop
                  </span>

                  <small>
                    Maximum 10 MB • 16:9 image
                  </small>

                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    disabled={loading || saving}
                    className={styles.hiddenInput}
                  />
                </label>
              )}
            </div>
          </section>

          {/* ========================================
              Community Visibility
          ======================================== */}

          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                Community Visibility
              </h2>

              <p className={styles.sectionDescription}>
                Choose how people can join your community.
              </p>
            </div>

            {/* ------------------------------------
                Visibility Options
            ------------------------------------ */}

            <div className={styles.visibilityOptions}>

              {/* Public */}

              <label
                className={`${styles.optionCard} ${
                  visibility === "public"
                    ? styles.optionCardSelected
                    : ""
                }`}
              >
                <input
                  type="radio"
                  name="communityVisibility"
                  value="public"
                  checked={visibility === "public"}
                  onChange={() =>
                    handleVisibilityChange("public")
                  }
                  disabled={loading || saving}
                />

                <div>
                  <strong>Public</strong>

                  <p>
                    Anyone can join your community immediately.
                  </p>
                </div>
              </label>

              {/* Private */}

              <label
                className={`${styles.optionCard} ${
                  visibility === "private"
                    ? styles.optionCardSelected
                    : ""
                }`}
              >
                <input
                  type="radio"
                  name="communityVisibility"
                  value="private"
                  checked={visibility === "private"}
                  onChange={() =>
                    handleVisibilityChange("private")
                  }
                  disabled={loading || saving || !canSelectPrivate}
                />

                <div>
                  <strong>Private{!canSelectPrivate ? " (Business plan only)" : ""}</strong>

                  <p>
                    Control membership through invitations
                    or join requests.
                  </p>
                </div>
              </label>
            </div>

            {/* ------------------------------------
                Private Access Settings
            ------------------------------------ */}

            {visibility === "private" && (
              <div className={styles.privateSettings}>
                <h3>
                  How can people join?
                </h3>

                <div className={styles.privateOptions}>

                  {/* Invite Only */}

                  <label className={styles.radioOption}>
                    <input
                      type="radio"
                      name="privateAccess"
                      value="invite"
                      checked={
                        privateAccess === "invite"
                      }
                      onChange={() =>
                        setPrivateAccess("invite")
                      }
                      disabled={loading || saving}
                    />

                    <div>
                      <strong>
                        Invite Only
                      </strong>

                      <p>
                        Users need a valid invitation code
                        to join.
                      </p>
                    </div>
                  </label>

                  {/* Request to Join */}

                  <label className={styles.radioOption}>
                    <input
                      type="radio"
                      name="privateAccess"
                      value="request"
                      checked={
                        privateAccess === "request"
                      }
                      onChange={() =>
                        setPrivateAccess("request")
                      }
                      disabled={loading || saving}
                    />

                    <div>
                      <strong>
                        Request to Join
                      </strong>

                      <p>
                        Users can request access. The
                        community owner must approve
                        membership requests.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            )}
          </section>

          </fieldset>

          {/* ========================================
              Error Message
          ======================================== */}

          {error && (
            <div
              className={styles.error}
              role="alert"
            >
              {error}
            </div>
          )}

          {/* ========================================
              Form Actions
          ======================================== */}

          <div className={styles.actions}>

            {/* Cancel */}

            <Link
              href={detailsHref}
              className={styles.cancelButton}
              aria-disabled={saving}
              onClick={(event) => {
                if (saving) {
                  event.preventDefault();
                }
              }}
            >
              Cancel
            </Link>

            {/* ------------------------------------
                Save Draft
            ------------------------------------ */}

            {!isPublishedEdit && (
              <button
                type="button"
                className={styles.draftButton}
                disabled={
                  loading ||
                  saving ||
                  !!photoToCrop ||
                  editUnavailable ||
                  !!draftRestriction
                }
                onClick={() =>
                  void handleSave("drafted")
                }
              >
                {savingAction === "drafted"
                  ? "Saving Draft..."
                  : isEditing
                    ? "Save Draft"
                    : "Save as Draft"}
              </button>
            )}

            {/* ------------------------------------
                Publish or Save Changes
            ------------------------------------ */}

            <button
              type="submit"
              className={styles.submitButton}
              disabled={
                loading ||
                saving ||
                !!photoToCrop ||
                editUnavailable ||
                !!publishRestriction
              }
            >
              {savingAction === "publicActive"
                ? isPublishedEdit
                  ? "Saving Changes..."
                  : "Publishing..."
                : isPublishedEdit
                  ? "Save Changes"
                  : "Publish Community"}
            </button>
          </div>
        </form>
      </div>

      {/* ========================================
          Community Image Cropper
      ======================================== */}

      {photoToCrop && (
        <ImageCropper
          file={photoToCrop}
          onApply={handleApplyCrop}
          onCancel={() =>
            setPhotoToCrop(null)
          }
        />
      )}

      {/* ==================================================
          Unsaved Changes Warning
      ================================================== */}

      {showLeaveConfirm && (
        <div
          className={styles.modalOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowLeaveConfirm(false);
            }
          }}
        >
          <div
            className={styles.confirmModal}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unsavedChangesTitle"
            aria-describedby="unsavedChangesDescription"
          >
            <button
              type="button"
              className={styles.modalClose}
              onClick={() => setShowLeaveConfirm(false)}
              aria-label="Close warning"
            >
              ×
            </button>

            <div className={styles.warningIcon} aria-hidden="true">
              <svg
                width="23"
                height="23"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10.3 3.9 2.5 17.4A2 2 0 0 0 4.2 20h15.6a2 2 0 0 0 1.7-2.6L13.7 3.9a2 2 0 0 0-3.4 0Z" />
                <path d="M12 9v4" />
                <path d="M12 17h.01" />
              </svg>
            </div>

            <h2
              id="unsavedChangesTitle"
              className={styles.confirmModalTitle}
            >
              Unsaved Changes
            </h2>

            <p
              id="unsavedChangesDescription"
              className={styles.confirmModalDescription}
            >
              Your changes haven't been saved.
            </p>

            <p className={styles.warningInstructions}>
              Use the save buttons at the bottom of the page
              to keep your changes.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}

export default function CreateCommunityPage() {
  return (
    <Suspense fallback={<p>Loading community form...</p>}>
      <CreateCommunityContent />
    </Suspense>
  );
}
