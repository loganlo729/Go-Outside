
"use client";

// ==================================================
// Imports
// ==================================================

// React
import {
  useEffect,
  useRef,
  useState,
} from "react";

// Next.js
import Link from "next/link";

import {
  useParams,
  useRouter,
  useSearchParams,
} from "next/navigation";

// Supabase
import { getSupabaseClient } from "../../../lib/supabase/client";

// Types
import type {
  CommunityRecord,
} from "../../../types/community";

// Components
import CommunityJoinButton from "../../../components/communities/CommunityJoinButton";

import CommunityTabs, {
  type CommunityHubTab,
} from "../../../components/communities/hub/CommunityTabs";

import CommunityManagement from "../../../components/communities/hub/CommunityManagement";

import CommunityEvents from "../../../components/communities/hub/CommunityEvents";


// Styles
import styles from "./CommunityDetails.module.css";

// ==================================================
// Formatting Utilities
// ==================================================

function formatDate(
  value: string | null | undefined
): string {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// ==================================================
// Community Details Page
// ==================================================

export default function CommunityDetailsPage() {
  // ==================================================
  // Navigation
  // ==================================================

  const { communityID } = useParams<{
    communityID: string;
  }>();

  const router = useRouter();
  const searchParams = useSearchParams();

  const from =
    searchParams.get("from") === "my_communities"
      ? "my_communities"
      : "all_communities";

  const backHref = `/communities/${from}`;

  // ==================================================
  // Community State
  // ==================================================

  const [community, setCommunity] =
    useState<CommunityRecord | null>(null);

  const [categoryName, setCategoryName] =
    useState("Uncategorized");

  const [ownerName, setOwnerName] =
    useState("Loading...");

  const [locationName, setLocationName] =
    useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ==================================================
  // Community Hub
  // ==================================================

  const [activeTab, setActiveTab] =
    useState<CommunityHubTab>("overview");

  // ==================================================
  // Authentication and Ownership
  // ==================================================

  const [viewerID, setViewerID] =
    useState<string | null>(null);

  const [authLoading, setAuthLoading] =
    useState(true);

  const [isMember, setIsMember] =
    useState(false);

  const isOwner =
    !!community &&
    !!viewerID &&
    community.ownerID === viewerID;

  // ==================================================
  // Management State
  // ==================================================

  const [managingCommunity, setManagingCommunity] =
    useState<"publishing" | "deleting" | null>(null);

  const [managementError, setManagementError] =
    useState("");

  const [showDeleteConfirm, setShowDeleteConfirm] =
    useState(false);

  const managingRef = useRef(false);

  // ==================================================
  // Community Status
  // ==================================================

  const isDrafted =
    community?.status === "drafted";

  const isPublished =
    community?.status === "publicActive";

  const canViewContent =
    isOwner ||
    (
      isPublished &&
      (
        community?.accessType === "public" ||
        isMember
      )
    );

  // ==================================================
  // Load Current User
  // ==================================================

  useEffect(() => {
    let active = true;

    const supabase = getSupabaseClient();

    async function loadViewer() {
      setAuthLoading(true);

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) {
          throw authError;
        }

        if (active) {
          setViewerID(user?.id ?? null);
        }
      } catch (authError) {
        console.error(
          "Unable to load current user:",
          authError
        );

        if (active) {
          setViewerID(null);
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    void loadViewer();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (active) {
          setViewerID(session?.user?.id ?? null);
        }
      }
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // ==================================================
  // Load Community Membership
  // ==================================================

  useEffect(() => {
    let active = true;

    async function loadMembership() {
      setIsMember(false);

      if (!viewerID || !communityID) {
        return;
      }

      const supabase = getSupabaseClient();

      const {
        data,
        error: membershipError,
      } = await supabase
        .from("CommunityMember")
        .select("userID")
        .eq("communityID", communityID)
        .eq("userID", viewerID)
        .maybeSingle();

      if (!active) {
        return;
      }

      if (membershipError) {
        console.error(
          "Unable to check community membership:",
          membershipError
        );

        return;
      }

      setIsMember(!!data);
    }

    void loadMembership();

    return () => {
      active = false;
    };
  }, [communityID, viewerID]);

  // ==================================================
  // Reset Unavailable Tabs
  // ==================================================

  useEffect(() => {
    if (
      activeTab === "manage" &&
      !isOwner
    ) {
      setActiveTab("overview");
    }

    if (
      activeTab === "events" &&
      !canViewContent
    ) {
      setActiveTab("overview");
    }
  }, [
    activeTab,
    isOwner,
    canViewContent,
  ]);

  // ==================================================
  // Load Community Details
  // ==================================================

  useEffect(() => {
    let active = true;

    async function loadCommunity() {
      const supabase = getSupabaseClient();

      setLoading(true);
      setError("");
      setCommunity(null);

      setCategoryName("Uncategorized");
      setOwnerName("Loading...");
      setLocationName("");
      setManagementError("");

      try {
        // ----------------------------------------
        // Community Record
        // ----------------------------------------

        const {
          data: communityData,
          error: communityError,
        } = await supabase
          .from("Community")
          .select("*")
          .eq("communityID", communityID)
          .maybeSingle();

        if (communityError) {
          throw communityError;
        }

        if (!active) {
          return;
        }

        if (!communityData) {
          setCommunity(null);
          return;
        }

        const record =
          communityData as CommunityRecord;

        setCommunity(record);

        // ----------------------------------------
        // Owner
        // ----------------------------------------

        if (record.ownerID) {
          const {
            data: ownerData,
            error: ownerError,
          } = await supabase
            .from("Profile")
            .select("displayName")
            .eq("userID", record.ownerID)
            .maybeSingle();

          if (!active) {
            return;
          }

          if (ownerError) {
            console.error(
              "Unable to load community owner:",
              ownerError
            );
          }

          setOwnerName(
            ownerData?.displayName || "Unknown"
          );
        } else {
          setOwnerName("Unknown");
        }

        // ----------------------------------------
        // Category
        // ----------------------------------------

        if (record.categoryID != null) {
          const {
            data: categoryData,
            error: categoryError,
          } = await supabase
            .from("Category")
            .select("categoryName")
            .eq("categoryID", record.categoryID)
            .maybeSingle();

          if (!active) {
            return;
          }

          if (categoryError) {
            console.error(
              "Unable to load community category:",
              categoryError
            );
          }

          setCategoryName(
            categoryData?.categoryName ||
            "Uncategorized"
          );
        }

        // ----------------------------------------
        // State
        // ----------------------------------------

        if (!record.stateCode) {
          setLocationName("Not specified");
          return;
        }

        const {
          data: stateData,
          error: stateError,
        } = await supabase
          .from("State")
          .select("stateName")
          .eq("stateCode", record.stateCode)
          .maybeSingle();

        if (!active) {
          return;
        }

        if (stateError) {
          console.error(
            "Unable to load community state:",
            stateError
          );
        }

        const stateName =
          stateData?.stateName ||
          record.stateCode;

        // ----------------------------------------
        // State-Wide Community
        // ----------------------------------------

        if (record.locationID == null) {
          setLocationName(stateName);
          return;
        }

        // ----------------------------------------
        // City-Specific Community
        // ----------------------------------------

        const {
          data: locationData,
          error: locationError,
        } = await supabase
          .from("Location")
          .select("locationName")
          .eq("id", record.locationID)
          .eq("stateCode", record.stateCode)
          .maybeSingle();

        if (!active) {
          return;
        }

        if (locationError) {
          console.error(
            "Unable to load community location:",
            locationError
          );
        }

        setLocationName(
          locationData?.locationName
            ? `${locationData.locationName}, ${stateName}`
            : stateName
        );
      } catch (loadError) {
        console.error(
          "Unable to load community details:",
          loadError
        );

        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load community details."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    if (communityID) {
      void loadCommunity();
    } else {
      setLoading(false);
      setError("Invalid community ID.");
    }

    return () => {
      active = false;
    };
  }, [communityID]);

  // ==================================================
  // Publish Draft Community
  // ==================================================

  async function handlePublishCommunity() {
    if (
      !community ||
      !isOwner ||
      !isDrafted ||
      authLoading ||
      managingRef.current
    ) {
      return;
    }

    setManagementError("");

    // ----------------------------------------
    // Validate Required Fields
    // ----------------------------------------

    if (
      !community.communityTitle?.trim() ||
      !community.categoryID ||
      !community.communityDescription?.trim() ||
      !community.stateCode?.trim()
    ) {
      setManagementError(
        "This draft is missing required information. Edit the community before publishing."
      );
      return;
    }

    managingRef.current = true;
    setManagingCommunity("publishing");

    try {
      const supabase = getSupabaseClient();

      // ----------------------------------------
      // Verify Ownership
      // ----------------------------------------

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      if (
        !user ||
        user.id !== community.ownerID
      ) {
        throw new Error(
          "Only the community owner can publish it."
        );
      }

      // ----------------------------------------
      // Publish
      // ----------------------------------------

      const {
        data,
        error: updateError,
      } = await supabase
        .from("Community")
        .update({
          status: "publicActive",
        })
        .eq("communityID", community.communityID)
        .eq("ownerID", user.id)
        .eq("status", "drafted")
        .select("communityID")
        .maybeSingle();

      if (updateError) {
        throw updateError;
      }

      if (!data) {
        throw new Error(
          "Unable to publish this community."
        );
      }

      setCommunity((previous) =>
        previous
          ? {
              ...previous,
              status: "publicActive",
            }
          : previous
      );

      router.refresh();
    } catch (publishError) {
      setManagementError(
        publishError instanceof Error
          ? publishError.message
          : "Unable to publish community."
      );
    } finally {
      managingRef.current = false;
      setManagingCommunity(null);
    }
  }

  // ==================================================
  // Delete Community
  // ==================================================

  function handleOpenDeleteConfirm() {
    if (
      !community ||
      !isOwner ||
      authLoading ||
      managingRef.current
    ) {
      return;
    }

    setManagementError("");
    setShowDeleteConfirm(true);
  }

  function handleCloseDeleteConfirm() {
    if (!managingRef.current) {
      setShowDeleteConfirm(false);
    }
  }

  async function handleDeleteCommunity() {
    if (
      !community ||
      !isOwner ||
      !showDeleteConfirm ||
      authLoading ||
      managingRef.current
    ) {
      return;
    }

    setManagementError("");

    managingRef.current = true;
    setManagingCommunity("deleting");

    try {
      const supabase = getSupabaseClient();

      // ----------------------------------------
      // Verify Ownership
      // ----------------------------------------

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      if (
        !user ||
        user.id !== community.ownerID
      ) {
        throw new Error(
          "Only the community owner can delete it."
        );
      }

      // ----------------------------------------
      // Delete
      // ----------------------------------------

      const {
        data,
        error: deleteError,
      } = await supabase
        .from("Community")
        .delete()
        .eq("communityID", community.communityID)
        .eq("ownerID", user.id)
        .select("communityID")
        .maybeSingle();

      if (deleteError) {
        throw deleteError;
      }

      if (!data) {
        throw new Error(
          "Unable to delete this community."
        );
      }

      // ----------------------------------------
      // Return to My Communities
      // ----------------------------------------

      router.replace(
        "/communities/my_communities"
      );

      router.refresh();
    } catch (deleteError) {
      setManagementError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete community."
      );
    } finally {
      managingRef.current = false;
      setManagingCommunity(null);
    }
  }

  // ==================================================
  // Render
  // ==================================================

  return (
    <main className={styles.page}>
      <div className={styles.container}>

        {/* ========================================
            Navigation and Owner Actions
        ======================================== */}

        <div className={styles.navigation}>

          {/* Back Navigation */}

          <Link
            href={backHref}
            className={styles.backLink}
          >
            ← Back to Communities
          </Link>

          {/* Owner Controls */}

          {!loading &&
            !error &&
            !authLoading &&
            isOwner &&
            (isDrafted || isPublished) && (
              <div className={styles.ownerActions}>

                {/* Edit Community */}

                <Link
                  href={`/communities/create_community?edit=${encodeURIComponent(
                    communityID
                  )}&from=${from}`}
                  className={styles.editCommunityButton}
                  aria-disabled={
                    !!managingCommunity
                  }
                  onClick={(event) => {
                    if (managingCommunity) {
                      event.preventDefault();
                    }
                  }}
                >
                  Edit Community
                </Link>

                {/* Publish Draft */}

                {isDrafted && (
                  <button
                    type="button"
                    className={
                      styles.publishCommunityButton
                    }
                    onClick={() =>
                      void handlePublishCommunity()
                    }
                    disabled={
                      !!managingCommunity
                    }
                  >
                    {managingCommunity === "publishing"
                      ? "Publishing..."
                      : "Publish Community"}
                  </button>
                )}

                {/* Delete Community */}

                <button
                  type="button"
                  className={
                    styles.deleteCommunityButton
                  }
                  onClick={
                    handleOpenDeleteConfirm
                  }
                  disabled={
                    !!managingCommunity
                  }
                  aria-label="Delete community"
                  title="Delete Community"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 6h18" />
                    <path d="M8 6V4h8v2" />
                    <path d="M19 6l-1 14H6L5 6" />
                    <path d="M10 10v7" />
                    <path d="M14 10v7" />
                  </svg>
                </button>
              </div>
            )}
        </div>

        {/* ========================================
            Management Error
        ======================================== */}

        {!!managementError && (
          <p
            role="alert"
            className={
              styles.managementError
            }
          >
            {managementError}
          </p>
        )}

        {/* ========================================
            Loading
        ======================================== */}

        {loading && (
          <p className={styles.message}>
            Loading community details...
          </p>
        )}

        {/* ========================================
            Error
        ======================================== */}

        {!loading && error && (
          <p
            role="alert"
            className={styles.error}
          >
            {error}
          </p>
        )}

        {/* ========================================
            Not Found
        ======================================== */}

        {!loading &&
          !error &&
          !community && (
            <div className={styles.emptyState}>
              <h1>
                Community Not Found
              </h1>

              <p>
                This community doesn't exist
                or is not available to view.
              </p>

              <Link href={backHref}>
                Browse Communities
              </Link>
            </div>
          )}

        {/* ========================================
            Community Details
        ======================================== */}

        {!loading &&
          !error &&
          community && (
            <>

              {/* --------------------------------
                  Community Image
              -------------------------------- */}

              <div className={styles.hero}>
                {community.communityImageURL
                  ?.startsWith("https://") ? (
                  <img
                    src={
                      community.communityImageURL
                    }
                    alt={
                      community.communityTitle ||
                      "Community photo"
                    }
                    className={
                      styles.heroImage
                    }
                  />
                ) : (
                  <div
                    className={
                      styles.imagePlaceholder
                    }
                  >
                    GO OUTSIDE
                  </div>
                )}
              </div>

              {/* ========================================
                  Community Header
              ======================================== */}

              <div className={styles.header}>
                <div
                  className={
                    styles.headerContent
                  }
                >

                  {/* Community Title */}

                  <h1 className={styles.title}>
                    {community.communityTitle ||
                      "Untitled Community"}
                  </h1>

                  {/* Community Owner */}

                  <p className={styles.owner}>
                    Owned by:{" "}
                    <strong
                      className={
                        styles.ownerName
                      }
                    >
                      {ownerName}
                    </strong>
                  </p>

                  {/* --------------------------------
                      Badges and Membership
                  -------------------------------- */}

                  <div
                    className={
                      styles.communityMembershipRow
                    }
                  >
                    <div className={styles.badges}>
                      <span
                        className={
                          community.accessType ===
                          "public"
                            ? styles.publicBadge
                            : styles.privateBadge
                        }
                      >
                        {community.accessType ===
                        "public"
                          ? "Public"
                          : "Private"}
                      </span>

                      {isDrafted && (
                        <span
                          className={
                            styles.draftBadge
                          }
                        >
                          Draft
                        </span>
                      )}
                    </div>

                    {isPublished &&
                      !authLoading && (
                        <CommunityJoinButton
                          community={community}
                        />
                      )}
                  </div>
                </div>
              </div>

              {/* ========================================
                  Community Hub Navigation
              ======================================== */}

              {!authLoading && (
                <CommunityTabs
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  isOwner={isOwner}
                  canViewContent={
                    canViewContent
                  }
                />
              )}

              {/* ========================================
                  Overview Tab
              ======================================== */}

              {activeTab === "overview" && (
                <div
                  className={
                    styles.detailsGrid
                  }
                >

                  {/* About Community */}

                  <section
                    className={
                      styles.descriptionCard
                    }
                  >
                    <h2
                      className={
                        styles.sectionTitle
                      }
                    >
                      About This Community
                    </h2>

                    <p
                      className={
                        styles.description
                      }
                    >
                      {community.communityDescription ||
                        "No description has been provided for this community."}
                    </p>
                  </section>

                  {/* Community Information */}

                  <aside
                    className={styles.infoCard}
                  >
                    <h2
                      className={
                        styles.sectionTitle
                      }
                    >
                      Community Information
                    </h2>

                    {/* Location */}

                    <div
                      className={
                        styles.infoRow
                      }
                    >
                      <span
                        className={
                          styles.infoLabel
                        }
                      >
                        Location
                      </span>

                      <span
                        className={
                          styles.infoValue
                        }
                      >
                        {locationName ||
                          community.stateCode ||
                          "Not specified"}
                      </span>
                    </div>

                    {/* Category */}

                    <div
                      className={
                        styles.infoRow
                      }
                    >
                      <span
                        className={
                          styles.infoLabel
                        }
                      >
                        Category
                      </span>

                      <span
                        className={
                          styles.infoValue
                        }
                      >
                        {categoryName}
                      </span>
                    </div>

                    {/* Created */}

                    <div
                      className={
                        styles.infoRow
                      }
                    >
                      <span
                        className={
                          styles.infoLabel
                        }
                      >
                        Created
                      </span>

                      <span
                        className={
                          styles.infoValue
                        }
                      >
                        {formatDate(
                          community.createdAt
                        )}
                      </span>
                    </div>
                  </aside>
                </div>
              )}

              {/* ========================================
                  Community Events Tab
              ======================================== */}

              {activeTab === "events" && canViewContent && (
                <CommunityEvents
                  communityID={community.communityID}
                  ownerID={community.ownerID}
                  isOwner={isOwner}
                  canViewContent={canViewContent}
                  isPublished={isPublished}
                />
              )}

              {/* ========================================
                  Manage Tab - Owner Only
              ======================================== */}

              {activeTab === "manage" && isOwner && (
                <CommunityManagement
                  communityID={community.communityID}
                  ownerID={community.ownerID}
                  isOwner={isOwner}
                  accessType={community.accessType}
                  allowJoinRequests={community.allowJoinRequests}
                  allowInviteCodes={community.allowInviteCodes}
                />
              )}

            </>
          )}
      </div>

      {/* ========================================
          Delete Confirmation Modal
      ======================================== */}

      {showDeleteConfirm &&
        community && (
          <div
            className={styles.modalOverlay}
            onMouseDown={(event) => {
              if (
                event.target ===
                event.currentTarget
              ) {
                handleCloseDeleteConfirm();
              }
            }}
          >
            <div
              className={styles.confirmModal}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={
                "deleteCommunityTitle"
              }
              aria-describedby={
                "deleteCommunityDescription"
              }
            >

              {/* Delete Icon */}

              <div
                className={
                  styles.deleteIconContainer
                }
                aria-hidden="true"
              >
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 6h18" />
                  <path d="M8 6V4h8v2" />
                  <path d="M19 6l-1 14H6L5 6" />
                  <path d="M10 10v7" />
                  <path d="M14 10v7" />
                </svg>
              </div>

              {/* Modal Title */}

              <h2
                id="deleteCommunityTitle"
                className={
                  styles.confirmModalTitle
                }
              >
                Delete Community?
              </h2>

              {/* Modal Description */}

              <p
                id="deleteCommunityDescription"
                className={
                  styles.confirmModalDescription
                }
              >
                Are you sure you want to
                permanently delete{" "}
                <strong>
                  "
                  {community.communityTitle ||
                    "Untitled Community"}
                  "
                </strong>
                ?

                <span
                  className={
                    styles.deleteWarning
                  }
                >
                  This action cannot be undone.
                </span>
              </p>

              {/* Modal Actions */}

              <div
                className={
                  styles.confirmModalActions
                }
              >
                <button
                  type="button"
                  className={
                    styles.keepCommunityButton
                  }
                  onClick={
                    handleCloseDeleteConfirm
                  }
                  disabled={
                    !!managingCommunity
                  }
                >
                  Keep Community
                </button>

                <button
                  type="button"
                  className={
                    styles.confirmDeleteButton
                  }
                  onClick={() =>
                    void handleDeleteCommunity()
                  }
                  disabled={
                    !!managingCommunity
                  }
                >
                  {managingCommunity ===
                  "deleting"
                    ? "Deleting..."
                    : "Delete Community"}
                </button>
              </div>

              {/* Modal Error */}

              {!!managementError && (
                <p
                  role="alert"
                  className={
                    styles.confirmModalError
                  }
                >
                  {managementError}
                </p>
              )}
            </div>
          </div>
        )}
    </main>
  );
}
