
"use client";

// ==================================================
// Imports
// ==================================================

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";

import EventCard from "../../events/EventCard";

import { getSupabaseClient } from "../../../lib/supabase/client";

import styles from "./CommunityEvents.module.css";

// ==================================================
// Types
// ==================================================

type EventItem = ComponentProps<typeof EventCard>["event"];

type EventRecord = EventItem & {
  eventID: string;
  eventTitle: string;
  eventDescription?: string | null;
  eventLocation?: string | null;
  eventStartTime?: string | null;
};

type CommunityEventShare = {
  communityID: string;
  eventID: string;
  sharedBy: string;
  sharedAt: string;
};

type EventToRemove = {
  eventID: string;
  eventTitle: string;
};

type Props = {
  communityID: string;
  ownerID: string;
  isOwner: boolean;
  canViewContent: boolean;
  isPublished: boolean;
};

// ==================================================
// Constants
// ==================================================

const PAGE_SIZE = 12;

const PUBLIC_EVENT_STATUS = "publicActive";

// ==================================================
// Utilities
// ==================================================

function getErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (
    error !== null &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return fallback;
}

function sanitizeSearch(value: string): string {
  return value
    .replace(/[,%()"'\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

// ==================================================
// Component
// ==================================================

export default function CommunityEvents({
  communityID,
  ownerID,
  isOwner,
  canViewContent,
  isPublished,
}: Props) {
  // ==================================================
  // Shared Event State
  // ==================================================

  const [shares, setShares] =
    useState<CommunityEventShare[]>([]);

  const [sharedEvents, setSharedEvents] =
    useState<EventRecord[]>([]);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  // ==================================================
  // Share Event Modal State
  // ==================================================

  const [showShareModal, setShowShareModal] =
    useState(false);

  const [search, setSearch] = useState("");

  const [debouncedSearch, setDebouncedSearch] =
    useState("");

  const [availableEvents, setAvailableEvents] =
    useState<EventRecord[]>([]);

  const [searchLoading, setSearchLoading] =
    useState(false);

  const [loadingMore, setLoadingMore] =
    useState(false);

  const [hasMore, setHasMore] =
    useState(false);

  const [page, setPage] =
    useState(0);

  // ==================================================
  // Remove Event Confirmation State
  // ==================================================

  const [eventToRemove, setEventToRemove] =
    useState<EventToRemove | null>(null);

  const [removeError, setRemoveError] =
    useState("");

  // ==================================================
  // Action State
  // ==================================================

  const [sharingID, setSharingID] =
    useState<string | null>(null);

  const [removingID, setRemovingID] =
    useState<string | null>(null);

  const [error, setError] =
    useState("");

  const [searchError, setSearchError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  // Prevent stale search responses.
  const searchVersionRef = useRef(0);

  // ==================================================
  // Fetch Shared Events
  // ==================================================

  const fetchSharedEvents = useCallback(
    async () => {
      const supabase = getSupabaseClient();

      // ----------------------------------------------
      // Retrieve Community Event Shares
      // ----------------------------------------------

      const {
        data: shareData,
        error: shareError,
      } = await supabase
        .from("CommunityEventShare")
        .select(
          "communityID, eventID, sharedBy, sharedAt"
        )
        .eq("communityID", communityID)
        .order("sharedAt", {
          ascending: false,
        });

      if (shareError) {
        throw shareError;
      }

      const records =
        (shareData ?? []) as CommunityEventShare[];

      if (records.length === 0) {
        return {
          shares: records,
          events: [] as EventRecord[],
        };
      }

      // ----------------------------------------------
      // Load Original Event Records
      // ----------------------------------------------

      const eventIDs = records.map(
        (record) => record.eventID
      );

      const {
        data: eventData,
        error: eventError,
      } = await supabase
        .from("Event")
        .select("*")
        .in("eventID", eventIDs)
        .eq("status", PUBLIC_EVENT_STATUS);

      if (eventError) {
        throw eventError;
      }

      const eventMap = new Map(
        ((eventData ?? []) as EventRecord[]).map(
          (event) => [
            event.eventID,
            event,
          ])
      );

      // ----------------------------------------------
      // Preserve Sharing Order
      // ----------------------------------------------

      const orderedEvents = records
        .map((record) =>
          eventMap.get(record.eventID)
        )
        .filter(
          (event): event is EventRecord =>
            event !== undefined
        );

      return {
        shares: records,
        events: orderedEvents,
      };
    },
    [communityID]
  );

  // ==================================================
  // Load Community Events
  // ==================================================

  useEffect(() => {
    let active = true;

    async function initialize() {
      setLoading(true);
      setError("");

      if (!canViewContent) {
        setShares([]);
        setSharedEvents([]);
        setLoading(false);
        return;
      }

      try {
        const result =
          await fetchSharedEvents();

        if (!active) {
          return;
        }

        setShares(result.shares);
        setSharedEvents(result.events);
      } catch (loadError) {
        if (!active) {
          return;
        }

        setError(
          getErrorMessage(
            loadError,
            "Unable to load community events."
          )
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, [
    canViewContent,
    fetchSharedEvents,
  ]);

  // ==================================================
  // Refresh Community Events
  // ==================================================

  async function handleRefresh() {
    if (
      refreshing ||
      sharingID ||
      removingID
    ) {
      return;
    }

    setRefreshing(true);
    setError("");

    try {
      const result =
        await fetchSharedEvents();

      setShares(result.shares);
      setSharedEvents(result.events);
    } catch (refreshError) {
      setError(
        getErrorMessage(
          refreshError,
          "Unable to refresh community events."
        )
      );
    } finally {
      setRefreshing(false);
    }
  }

  // ==================================================
  // Shared Event IDs
  // ==================================================

  const sharedIDs = useMemo(
    () =>
      new Set(
        shares.map(
          (share) => share.eventID
        )
      ),
    [shares]
  );

  // ==================================================
  // Debounce Search
  // ==================================================

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(
        search.trim()
      );
    }, 350);

    return () => {
      clearTimeout(timeout);
    };
  }, [search]);

  // ==================================================
  // Search Published Public Events
  // ==================================================

  const searchEvents = useCallback(
    async (pageNumber: number) => {
      const supabase = getSupabaseClient();

      const from =
        pageNumber * PAGE_SIZE;

      // Fetch one extra result for pagination.
      const to =
        from + PAGE_SIZE;

      let query = supabase
        .from("Event")
        .select("*")
        .eq(
          "status",
          PUBLIC_EVENT_STATUS
        )
        .gte(
          "eventStartTime",
          new Date().toISOString()
        )
        .order("eventStartTime", {
          ascending: true,
        })
        .range(from, to);

      // ----------------------------------------------
      // Search Event Fields
      // ----------------------------------------------

      const cleanSearch =
        sanitizeSearch(
          debouncedSearch
        );

      if (cleanSearch) {
        const pattern =
          `%${cleanSearch}%`;

        query = query.or(
          `eventTitle.ilike.${pattern},` +
          `eventDescription.ilike.${pattern},` +
          `eventLocation.ilike.${pattern}`
        );
      }

      const {
        data,
        error: queryError,
      } = await query;

      if (queryError) {
        throw queryError;
      }

      const results =
        (data ?? []) as EventRecord[];

      return {
        events: results.slice(
          0,
          PAGE_SIZE
        ),
        hasMore:
          results.length > PAGE_SIZE,
      };
    },
    [debouncedSearch]
  );

  // ==================================================
  // Load Search Results
  // ==================================================

  useEffect(() => {
    if (
      !showShareModal ||
      !isOwner ||
      !isPublished
    ) {
      return;
    }

    let active = true;

    const version =
      ++searchVersionRef.current;

    async function initializeSearch() {
      setSearchLoading(true);
      setSearchError("");
      setAvailableEvents([]);
      setHasMore(false);
      setPage(0);

      try {
        const result =
          await searchEvents(0);

        if (
          !active ||
          version !==
            searchVersionRef.current
        ) {
          return;
        }

        setAvailableEvents(
          result.events
        );

        setHasMore(
          result.hasMore
        );
      } catch (queryError) {
        if (
          !active ||
          version !==
            searchVersionRef.current
        ) {
          return;
        }

        setSearchError(
          getErrorMessage(
            queryError,
            "Unable to search public events."
          )
        );
      } finally {
        if (
          active &&
          version ===
            searchVersionRef.current
        ) {
          setSearchLoading(false);
        }
      }
    }

    void initializeSearch();

    return () => {
      active = false;
      searchVersionRef.current++;
    };
  }, [
    showShareModal,
    isOwner,
    isPublished,
    searchEvents,
  ]);

  // ==================================================
  // Load More Search Results
  // ==================================================

  async function handleLoadMore() {
    if (
      loadingMore ||
      searchLoading ||
      !hasMore ||
      sharingID
    ) {
      return;
    }

    setLoadingMore(true);
    setSearchError("");

    const version =
      searchVersionRef.current;

    try {
      const nextPage =
        page + 1;

      const result =
        await searchEvents(nextPage);

      if (
        version !==
        searchVersionRef.current
      ) {
        return;
      }

      setAvailableEvents(
        (previous) => {
          const existing =
            new Set(
              previous.map(
                (event) =>
                  event.eventID
              )
            );

          return [
            ...previous,
            ...result.events.filter(
              (event) =>
                !existing.has(
                  event.eventID
                )
            ),
          ];
        }
      );

      setPage(nextPage);

      setHasMore(
        result.hasMore
      );
    } catch (loadError) {
      if (
        version ===
        searchVersionRef.current
      ) {
        setSearchError(
          getErrorMessage(
            loadError,
            "Unable to load more events."
          )
        );
      }
    } finally {
      if (
        version ===
        searchVersionRef.current
      ) {
        setLoadingMore(false);
      }
    }
  }

  // ==================================================
  // Selectable Events
  // ==================================================

  const selectableEvents = useMemo(
    () =>
      availableEvents.filter(
        (event) =>
          !sharedIDs.has(
            event.eventID
          )
      ),
    [
      availableEvents,
      sharedIDs,
    ]
  );

  // ==================================================
  // Share Modal Controls
  // ==================================================

  function handleOpenShareModal() {
    if (
      !isOwner ||
      !isPublished
    ) {
      return;
    }

    setSearch("");
    setDebouncedSearch("");
    setSearchError("");
    setShowShareModal(true);
  }

  function handleCloseShareModal() {
    if (sharingID) {
      return;
    }

    setShowShareModal(false);
    setSearch("");
    setSearchError("");
  }

  // ==================================================
  // Share Existing Event
  // ==================================================

  async function handleShareEvent(
    eventID: string
  ) {
    if (
      !isOwner ||
      !isPublished ||
      sharingID ||
      removingID ||
      sharedIDs.has(eventID)
    ) {
      return;
    }

    const selectedEvent =
      availableEvents.find(
        (event) =>
          event.eventID === eventID
      );

    if (!selectedEvent) {
      setSearchError(
        "The selected event is unavailable."
      );
      return;
    }

    setSharingID(eventID);
    setError("");
    setSearchError("");
    setSuccess("");

    try {
      const supabase =
        getSupabaseClient();

      // ----------------------------------------------
      // Verify Community Owner
      // ----------------------------------------------

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      if (
        !user ||
        user.id !== ownerID
      ) {
        throw new Error(
          "Only the community owner can share events."
        );
      }

      // ----------------------------------------------
      // Create Event Share
      // ----------------------------------------------

      const {
        error: insertError,
      } = await supabase
        .from("CommunityEventShare")
        .insert({
          communityID,
          eventID,
          sharedBy: user.id,
        });

      if (insertError) {
        throw insertError;
      }

      // ----------------------------------------------
      // Refresh Community Events
      // ----------------------------------------------

      const result =
        await fetchSharedEvents();

      setShares(
        result.shares
      );

      setSharedEvents(
        result.events
      );

      setSuccess(
        `"${selectedEvent.eventTitle}" was shared with this community.`
      );

      setShowShareModal(false);
      setSearch("");
    } catch (shareError) {
      setSearchError(
        getErrorMessage(
          shareError,
          "Unable to share this event."
        )
      );
    } finally {
      setSharingID(null);
    }
  }

  // ==================================================
  // Open Remove Confirmation
  // ==================================================

  function handleOpenRemoveConfirm(
    eventID: string,
    eventTitle: string
  ) {
    if (
      !isOwner ||
      removingID ||
      sharingID
    ) {
      return;
    }

    setRemoveError("");
    setError("");
    setSuccess("");

    setEventToRemove({
      eventID,
      eventTitle,
    });
  }

  // ==================================================
  // Close Remove Confirmation
  // ==================================================

  function handleCloseRemoveConfirm() {
    if (removingID) {
      return;
    }

    setEventToRemove(null);
    setRemoveError("");
  }

  // ==================================================
  // Confirm Remove Shared Event
  // ==================================================

  async function handleConfirmRemoveEvent() {
    if (
      !isOwner ||
      !eventToRemove ||
      removingID ||
      sharingID
    ) {
      return;
    }

    const {
      eventID,
    } = eventToRemove;

    setRemovingID(eventID);
    setRemoveError("");
    setError("");
    setSuccess("");

    try {
      const supabase =
        getSupabaseClient();

      // ----------------------------------------------
      // Verify Community Owner
      // ----------------------------------------------

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      if (
        !user ||
        user.id !== ownerID
      ) {
        throw new Error(
          "Only the community owner can remove shared events."
        );
      }

      // ----------------------------------------------
      // Remove Share Relationship Only
      // ----------------------------------------------

      const {
        data,
        error: deleteError,
      } = await supabase
        .from("CommunityEventShare")
        .delete()
        .eq(
          "communityID",
          communityID
        )
        .eq(
          "eventID",
          eventID
        )
        .select("eventID")
        .maybeSingle();

      if (deleteError) {
        throw deleteError;
      }

      if (!data) {
        throw new Error(
          "This event is no longer shared with the community."
        );
      }

      // ----------------------------------------------
      // Update Local Display
      // ----------------------------------------------

      setShares(
        (previous) =>
          previous.filter(
            (share) =>
              share.eventID !== eventID
          )
      );

      setSharedEvents(
        (previous) =>
          previous.filter(
            (event) =>
              event.eventID !== eventID
          )
      );

      // ----------------------------------------------
      // Close Modal
      // ----------------------------------------------

      setEventToRemove(null);

    } catch (removeError) {
      setRemoveError(
        getErrorMessage(
          removeError,
          "Unable to remove shared event."
        )
      );
    } finally {
      setRemovingID(null);
    }
  }

  // ==================================================
  // Render
  // ==================================================

  if (!canViewContent) {
    return null;
  }

  return (
    <section
      className={styles.container}
      style={{
        backgroundColor: "#c9dfcd",
        borderColor: "#b9d2be",
      }}
    >
      {/* ========================================
          Header
      ======================================== */}

      <div className={styles.header}>
        <div>
          <h2 className={styles.heading}>
            Community Events
          </h2>

          <p className={styles.subtitle}>
            Events shared by the community owner.
          </p>
        </div>

        <div className={styles.headerActions}>
          {/* Refresh */}

          <button
            type="button"
            className={styles.refreshButton}
            onClick={() =>
              void handleRefresh()
            }
            disabled={
              refreshing ||
              sharingID !== null ||
              removingID !== null
            }
          >
            {refreshing
              ? "Refreshing..."
              : "Refresh"}
          </button>

          {/* Share Event - Owner Only */}

          {isOwner && isPublished && (
            <button
              type="button"
              className={styles.shareButton}
              onClick={
                handleOpenShareModal
              }
              disabled={
                sharingID !== null ||
                removingID !== null
              }
            >
              + Share Event
            </button>
          )}
        </div>
      </div>

      {/* ========================================
          Feedback
      ======================================== */}

      {error && (
        <p
          role="alert"
          className={styles.error}
        >
          {error}
        </p>
      )}

      {success && (
        <p
          role="status"
          className={styles.success}
        >
          {success}
        </p>
      )}

      {/* ========================================
          Shared Community Events
      ======================================== */}

      {loading ? (
        <p className={styles.message}>
          Loading community events...
        </p>
     ) : sharedEvents.length === 0 ? (
        <div className={styles.emptyState}>
            <h3>No shared events yet.</h3>
        </div>
        ) : (
        <div className={styles.eventGrid}>
          {sharedEvents.map(
            (event) => (
              <div
                key={event.eventID}
                className={
                  styles.eventGridItem
                }
                style={{
                  display: "flex",
                  flexDirection: "column",
                  minWidth: 0,
                  gap: 12,
                }}
              >
                {/* Original Event Card */}

                <EventCard
                  event={event}
                />

                {/* Owner-Only Remove Button */}

                {isOwner && (
                  <button
                    type="button"
                    className={
                      styles.removeButton
                    }
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "100%",
                      minHeight: 44,
                      padding: "10px 16px",
                      marginTop: 0,
                      backgroundColor: "#ffffff",
                      border:
                        "2px solid #cf7971",
                      borderRadius: 10,
                      color: "#b42318",
                      fontFamily: "inherit",
                      fontSize: 14,
                      fontWeight: 800,
                      cursor:
                        removingID !== null
                          ? "wait"
                          : "pointer",
                    }}
                    disabled={
                      removingID !== null ||
                      sharingID !== null
                    }
                    onClick={() =>
                      handleOpenRemoveConfirm(
                        event.eventID,
                        event.eventTitle
                      )
                    }
                  >
                    Remove From Community
                  </button>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* ========================================
          Share Event Modal - Owner Only
      ======================================== */}

      {showShareModal &&
        isOwner &&
        isPublished && (
          <div
            className={
              styles.modalOverlay
            }
            onMouseDown={(event) => {
              if (
                event.target ===
                  event.currentTarget &&
                !sharingID
              ) {
                handleCloseShareModal();
              }
            }}
          >
            <div
              className={styles.modal}
              role="dialog"
              aria-modal="true"
              aria-labelledby="shareEventTitle"
            >
              {/* ------------------------------------
                  Modal Header
              ------------------------------------ */}

              <div
                className={
                  styles.modalHeader
                }
              >
                <div>
                  <h2
                    id="shareEventTitle"
                    className={
                      styles.modalTitle
                    }
                  >
                    Share an Event
                  </h2>

                  <p
                    className={
                      styles.modalDescription
                    }
                  >
                    Click any published public
                    event to share it with
                    this community.
                  </p>
                </div>

                <button
                  type="button"
                  className={
                    styles.closeButton
                  }
                  aria-label={
                    "Close event selection"
                  }
                  disabled={
                    sharingID !== null
                  }
                  onClick={
                    handleCloseShareModal
                  }
                >
                  ×
                </button>
              </div>

              {/* ------------------------------------
                  Search Public Events
              ------------------------------------ */}

              <div
                className={
                  styles.searchBar
                }
              >
                <input
                  type="search"
                  className={
                    styles.searchInput
                  }
                  placeholder={
                    "Search event title or location..."
                  }
                  aria-label={
                    "Search public events"
                  }
                  value={search}
                  onChange={(event) =>
                    setSearch(
                      event.target.value
                    )
                  }
                  disabled={
                    sharingID !== null
                  }
                />
              </div>

              {/* ------------------------------------
                  Search Results
              ------------------------------------ */}

              <div
                className={
                  styles.modalContent
                }
              >
                {searchError && (
                  <p
                    role="alert"
                    className={
                      styles.error
                    }
                  >
                    {searchError}
                  </p>
                )}

                {searchLoading ? (
                  <p
                    className={
                      styles.message
                    }
                  >
                    Searching events...
                  </p>
                ) : selectableEvents.length ===
                  0 ? (
                  <div
                    className={
                      styles.emptyState
                    }
                  >
                    <h3>
                      No Events Found
                    </h3>

                    <p>
                      Try a different search
                      or load additional
                      upcoming events.
                    </p>
                  </div>
                ) : (
                  /* ==============================
                     Clickable Event Card Grid
                  ============================== */

                  <div
                    className={
                      styles.pickerGrid
                    }
                  >
                    {selectableEvents.map(
                      (event) => (
                        <div
                          key={
                            event.eventID
                          }
                          className={
                            styles.pickerItem
                          }
                          style={{
                            position:
                              "relative",
                            display: "flex",
                            flexDirection:
                              "column",
                            minWidth: 0,
                            borderRadius: 14,
                            overflow:
                              "visible",
                          }}
                        >
                          {/* Original Event Card */}

                          <EventCard
                            event={event}
                          />

                          {/* Clickable Card Overlay */}

                          <button
                            type="button"
                            className={
                              styles.pickerCardButton
                            }
                            style={{
                              position:
                                "absolute",
                              inset: 0,
                              zIndex: 2,
                              width: "100%",
                              height: "100%",
                              padding: 0,
                              margin: 0,
                              border:
                                "2px solid transparent",
                              borderRadius: 14,
                              background:
                                "transparent",
                              cursor:
                                sharingID
                                  ? "wait"
                                  : "pointer",
                            }}
                            disabled={
                              sharingID !== null
                            }
                            aria-label={`Share ${event.eventTitle} to this community`}
                            title={`Share ${event.eventTitle}`}
                            onClick={() =>
                              void handleShareEvent(
                                event.eventID
                              )
                            }
                          />

                          {/* Sharing Indicator */}

                          {sharingID ===
                            event.eventID && (
                            <div
                              className={
                                styles.sharingOverlay
                              }
                              role="status"
                              style={{
                                position:
                                  "absolute",
                                inset: 0,
                                zIndex: 3,
                                display:
                                  "flex",
                                alignItems:
                                  "center",
                                justifyContent:
                                  "center",
                                background:
                                  "rgba(255, 255, 255, 0.85)",
                                borderRadius: 14,
                                color:
                                  "#2f6136",
                                fontSize: 18,
                                fontWeight:
                                  800,
                                pointerEvents:
                                  "none",
                              }}
                            >
                              Sharing...
                            </div>
                          )}
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* --------------------------------
                    Pagination
                -------------------------------- */}

                {hasMore &&
                  !searchLoading && (
                    <div
                      className={
                        styles.loadMoreRow
                      }
                    >
                      <button
                        type="button"
                        className={
                          styles.loadMoreButton
                        }
                        disabled={
                          loadingMore ||
                          sharingID !== null
                        }
                        onClick={() =>
                          void handleLoadMore()
                        }
                      >
                        {loadingMore
                          ? "Loading..."
                          : "Load More Events"}
                      </button>
                    </div>
                  )}
              </div>
            </div>
          </div>
        )}

      {/* ========================================
          Remove Event Confirmation Modal
      ======================================== */}

      {eventToRemove && isOwner && (
        <div
          className={styles.modalOverlay}
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !removingID
            ) {
              handleCloseRemoveConfirm();
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="removeEventTitle"
            aria-describedby="removeEventDescription"
            style={{
              width: "100%",
              maxWidth: 440,
              padding: 28,
              backgroundColor: "#ffffff",
              border: "1px solid #dce6d8",
              borderRadius: 16,
              boxShadow:
                "0 18px 55px rgba(0, 0, 0, 0.2)",
              boxSizing: "border-box",
            }}
          >
            {/* ------------------------------------
                Confirmation Title
            ------------------------------------ */}

            <h2
              id="removeEventTitle"
              style={{
                margin: "0 0 14px",
                color: "#203326",
                fontSize: 23,
                fontWeight: 800,
              }}
            >
              Remove Event?
            </h2>

            {/* ------------------------------------
                Confirmation Description
            ------------------------------------ */}

            <p
              id="removeEventDescription"
              style={{
                margin: "0 0 12px",
                color: "#526854",
                fontSize: 14,
                lineHeight: 1.6,
              }}
            >
              Are you sure you want to remove{" "}
              <strong>
                "{eventToRemove.eventTitle}"
              </strong>{" "}
              from this community?
            </p>

            <p
              style={{
                margin: "0 0 24px",
                color: "#738076",
                fontSize: 13,
                lineHeight: 1.6,
              }}
            >
              The original event will remain
              available in All Events. Only its
              association with this community
              will be removed.
            </p>

            {/* ------------------------------------
                Removal Error
            ------------------------------------ */}

            {removeError && (
              <p
                role="alert"
                style={{
                  margin: "0 0 18px",
                  padding: "12px 14px",
                  backgroundColor: "#fff1ef",
                  border: "1px solid #efc4bf",
                  borderRadius: 8,
                  color: "#b42318",
                  fontSize: 13,
                }}
              >
                {removeError}
              </p>
            )}

            {/* ------------------------------------
                Modal Actions
            ------------------------------------ */}

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <button
                type="button"
                onClick={
                  handleCloseRemoveConfirm
                }
                disabled={
                  removingID !== null
                }
                style={{
                  padding: "11px 18px",
                  backgroundColor: "#ffffff",
                  border:
                    "1px solid #8fb28a",
                  borderRadius: 9,
                  color: "#476f41",
                  fontFamily: "inherit",
                  fontSize: 13,
                  fontWeight: 800,
                  cursor:
                    removingID
                      ? "not-allowed"
                      : "pointer",
                }}
              >
                Keep Event
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleConfirmRemoveEvent()
                }
                disabled={
                  removingID !== null
                }
                style={{
                  padding: "11px 18px",
                  backgroundColor: "#b42318",
                  border:
                    "1px solid #b42318",
                  borderRadius: 9,
                  color: "#ffffff",
                  fontFamily: "inherit",
                  fontSize: 13,
                  fontWeight: 800,
                  cursor:
                    removingID
                      ? "wait"
                      : "pointer",
                  opacity:
                    removingID
                      ? 0.6
                      : 1,
                }}
              >
                {removingID
                  ? "Removing..."
                  : "Remove Event"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
