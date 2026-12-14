
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useFocusEffect } from "expo-router";

import { Ionicons } from "@expo/vector-icons";

// ==================================================
// Components
// ==================================================

import EventCard from "../../events/EventCard";

// ==================================================
// Supabase
// ==================================================

import { supabase } from "../../../lib/supabase";

// ==================================================
// Types
// ==================================================

import type {
  EventRecord,
} from "../../../types/event";

type CommunityEventShare = {
  communityID: string;
  eventID: string;
  sharedBy: string;
  sharedAt: string;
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
// Helpers
// ==================================================

function getErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return fallback;
}

// ==================================================
// Community Events
// ==================================================

export default function CommunityEvents({
  communityID,
  ownerID,
  isOwner,
  canViewContent,
  isPublished,
}: Props) {
  // ==================================================
  // Shared Events State
  // ==================================================

  const [shares, setShares] =
    useState<CommunityEventShare[]>([]);

  const [sharedEvents, setSharedEvents] =
    useState<EventRecord[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  // ==================================================
  // Share Event Modal State
  // ==================================================

  const [showShareModal, setShowShareModal] =
    useState(false);

  const [search, setSearch] =
    useState("");

  const [availableEvents, setAvailableEvents] =
    useState<EventRecord[]>([]);

  const [searchLoading, setSearchLoading] =
    useState(false);

  const [searchError, setSearchError] =
    useState("");

  const [page, setPage] =
    useState(0);

  const [hasMore, setHasMore] =
    useState(false);

  const [loadingMore, setLoadingMore] =
    useState(false);

  // ==================================================
  // Actions
  // ==================================================

  const [sharingID, setSharingID] =
    useState<string | null>(null);

  const [removingID, setRemovingID] =
    useState<string | null>(null);

  const [eventToRemove, setEventToRemove] =
    useState<EventRecord | null>(null);

  // ==================================================
  // Shared Event IDs
  // ==================================================

  const sharedIDs = useMemo(
    () =>
      new Set(
        shares.map((share) => share.eventID)
      ),
    [shares]
  );

  // ==================================================
  // Fetch Shared Events
  // ==================================================

  const fetchSharedEvents = useCallback(
    async () => {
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
      // Load Original Published Events
      // ----------------------------------------------

      const eventIDs = records.map(
        (item) => item.eventID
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
          ]
        )
      );

      const orderedEvents = records
        .map((item) =>
          eventMap.get(item.eventID)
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
  // Load Shared Events
  // ==================================================

  const load = useCallback(async () => {
    if (!canViewContent) {
      setShares([]);
      setSharedEvents([]);
      setLoading(false);
      return;
    }

    setError("");

    try {
      const result =
        await fetchSharedEvents();

      setShares(result.shares);
      setSharedEvents(result.events);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to load community events."
        )
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [
    canViewContent,
    fetchSharedEvents,
  ]);

  // ==================================================
  // Refresh on Screen Focus
  // ==================================================

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load])
  );

  // ==================================================
  // Pull / Manual Refresh
  // ==================================================

  async function handleRefresh() {
    if (refreshing) {
      return;
    }

    setRefreshing(true);
    await load();
  }

  // ==================================================
  // Search Published Events
  // ==================================================

  const searchEvents = useCallback(
    async (
      searchPage: number,
      query: string
    ) => {
      const now = new Date().toISOString();

      let request = supabase
        .from("Event")
        .select("*")
        .eq("status", PUBLIC_EVENT_STATUS)
        .gte("eventStartTime", now)
        .order("eventStartTime", {
          ascending: true,
        });

      const cleanSearch = query
        .trim()
        .replace(/[,%()"'\\]/g, " ")
        .replace(/\s+/g, " ")
        .slice(0, 100);

      if (cleanSearch) {
        request = request.or(
          [
            `eventTitle.ilike.%${cleanSearch}%`,
            `eventDescription.ilike.%${cleanSearch}%`,
            `eventLocation.ilike.%${cleanSearch}%`,
          ].join(",")
        );
      }

      const start =
        searchPage * PAGE_SIZE;

      const {
        data,
        error: queryError,
      } = await request.range(
        start,
        start + PAGE_SIZE
      );

      if (queryError) {
        throw queryError;
      }

      const records =
        (data ?? []) as EventRecord[];

      return {
        events: records.slice(0, PAGE_SIZE),
        hasMore: records.length > PAGE_SIZE,
      };
    },
    []
  );

  // ==================================================
  // Initialize Search When Modal Opens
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

    async function initialize() {
      setSearchLoading(true);
      setSearchError("");
      setPage(0);

      try {
        const result =
          await searchEvents(0, search);

        if (!active) {
          return;
        }

        setAvailableEvents(result.events);
        setHasMore(result.hasMore);
      } catch (err) {
        if (active) {
          setSearchError(
            getErrorMessage(
              err,
              "Unable to search events."
            )
          );
        }
      } finally {
        if (active) {
          setSearchLoading(false);
        }
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, [
    showShareModal,
    isOwner,
    isPublished,
    searchEvents,
  ]);

  // ==================================================
  // Submit Event Search
  // ==================================================

  async function handleSearch() {
    if (searchLoading) {
      return;
    }

    setSearchLoading(true);
    setSearchError("");
    setPage(0);

    try {
      const result =
        await searchEvents(0, search);

      setAvailableEvents(result.events);
      setHasMore(result.hasMore);
    } catch (err) {
      setSearchError(
        getErrorMessage(
          err,
          "Unable to search events."
        )
      );
    } finally {
      setSearchLoading(false);
    }
  }

  // ==================================================
  // Load More Search Results
  // ==================================================

  async function handleLoadMore() {
    if (
      loadingMore ||
      searchLoading ||
      !hasMore
    ) {
      return;
    }

    setLoadingMore(true);
    setSearchError("");

    try {
      const nextPage = page + 1;

      const result =
        await searchEvents(
          nextPage,
          search
        );

      setAvailableEvents((previous) => {
        const existing = new Set(
          previous.map(
            (event) => event.eventID
          )
        );

        return [
          ...previous,
          ...result.events.filter(
            (event) =>
              !existing.has(event.eventID)
          ),
        ];
      });

      setPage(nextPage);
      setHasMore(result.hasMore);
    } catch (err) {
      setSearchError(
        getErrorMessage(
          err,
          "Unable to load more events."
        )
      );
    } finally {
      setLoadingMore(false);
    }
  }

  // ==================================================
  // Events Not Already Shared
  // ==================================================

  const selectableEvents = useMemo(
    () =>
      availableEvents.filter(
        (event) =>
          !sharedIDs.has(event.eventID)
      ),
    [
      availableEvents,
      sharedIDs,
    ]
  );

  // ==================================================
  // Verify Community Owner
  // ==================================================

  async function verifyOwner() {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      throw authError;
    }

    if (
      !user ||
      user.id !== ownerID ||
      !isOwner
    ) {
      throw new Error(
        "Only the community owner can manage shared events."
      );
    }

    return user.id;
  }

  // ==================================================
  // Share an Event
  // ==================================================

  async function handleShareEvent(
    eventID: string
  ) {
    if (
      !isOwner ||
      !isPublished ||
      sharingID ||
      removingID
    ) {
      return;
    }

    setSharingID(eventID);
    setSearchError("");

    try {
      const userID =
        await verifyOwner();

      const { error: insertError } =
        await supabase
          .from("CommunityEventShare")
          .insert({
            communityID,
            eventID,
            sharedBy: userID,
          });

      if (insertError) {
        throw insertError;
      }

      const result =
        await fetchSharedEvents();

      setShares(result.shares);
      setSharedEvents(result.events);

      setShowShareModal(false);
      setSearch("");
    } catch (err) {
      setSearchError(
        getErrorMessage(
          err,
          "Unable to share this event."
        )
      );
    } finally {
      setSharingID(null);
    }
  }

  // ==================================================
  // Remove Shared Event
  // ==================================================

  async function handleRemoveEvent() {
    if (
      !eventToRemove ||
      !isOwner ||
      removingID
    ) {
      return;
    }

    const eventID =
      eventToRemove.eventID;

    setRemovingID(eventID);
    setError("");

    try {
      await verifyOwner();

      const {
        data,
        error: deleteError,
      } = await supabase
        .from("CommunityEventShare")
        .delete()
        .eq("communityID", communityID)
        .eq("eventID", eventID)
        .select("eventID");

      if (deleteError) {
        throw deleteError;
      }

      if (!data?.length) {
        throw new Error(
          "This event is no longer shared."
        );
      }

      setShares((previous) =>
        previous.filter(
          (item) =>
            item.eventID !== eventID
        )
      );

      setSharedEvents((previous) =>
        previous.filter(
          (event) =>
            event.eventID !== eventID
        )
      );

      setEventToRemove(null);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to remove this event."
        )
      );
    } finally {
      setRemovingID(null);
    }
  }

  // ==================================================
  // Event Date Formatting
  // ==================================================

  function formatDate(
    value: string | null | undefined
  ) {
    if (!value) {
      return "Date TBD";
    }

    const date = new Date(value);

    if (
      Number.isNaN(date.getTime())
    ) {
      return "Date TBD";
    }

    return date.toLocaleString(
      "en-US",
      {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }
    );
  }

  // ==================================================
  // Access Restriction
  // ==================================================

  if (!canViewContent) {
    return null;
  }

  // ==================================================
  // Render
  // ==================================================

  return (
    <View style={styles.container}>
      {/* ========================================
          Section Header
      ======================================== */}

      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.heading}>
            Community Events
          </Text>

          <Text style={styles.subtitle}>
            Events shared by the community owner.
          </Text>
        </View>

        {isOwner && isPublished && (
          <Pressable
            style={styles.shareButton}
            onPress={() => {
              setSearch("");
              setSearchError("");
              setShowShareModal(true);
            }}
          >
            <Ionicons
              name="add"
              size={17}
              color="#FFFFFF"
            />

            <Text style={styles.shareButtonText}>
              Share Event
            </Text>
          </Pressable>
        )}
      </View>

      {/* ========================================
          Refresh
      ======================================== */}

      <Pressable
        style={styles.refreshButton}
        onPress={() =>
          void handleRefresh()
        }
        disabled={refreshing}
      >
        <Ionicons
          name="refresh"
          size={16}
          color="#476F41"
        />

        <Text style={styles.refreshText}>
          {refreshing
            ? "Refreshing..."
            : "Refresh"}
        </Text>
      </Pressable>

      {/* ========================================
          Errors
      ======================================== */}

      {!!error && (
        <Text style={styles.error}>
          {error}
        </Text>
      )}

      {/* ========================================
          Shared Events
      ======================================== */}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color="#476F41"
          />

          <Text style={styles.message}>
            Loading community events...
          </Text>
        </View>
      ) : sharedEvents.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons
            name="calendar-outline"
            size={34}
            color="#789576"
          />

          <Text style={styles.emptyTitle}>
            No Shared Events Yet
          </Text>

          <Text style={styles.message}>
            Events shared with this community
            will appear here.
          </Text>
        </View>
      ) : (
        <View style={styles.eventList}>
          {sharedEvents.map((event) => (
            <View
              key={event.eventID}
              style={styles.eventItem}
            >
              {/* Existing Mobile Event Card */}

              <EventCard
                event={event}
                from="all_events"
                layout="horizontal"
              />

              {/* Owner Removal Action */}

              {isOwner && (
                <Pressable
                  style={styles.removeButton}
                  onPress={() =>
                    setEventToRemove(event)
                  }
                  disabled={
                    removingID !== null
                  }
                >
                  <Ionicons
                    name="trash-outline"
                    size={15}
                    color="#B42318"
                  />

                  <Text style={styles.removeText}>
                    Remove From Community
                  </Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>
      )}

      {/* ========================================
          Share Event Modal
      ======================================== */}

      <Modal
        visible={showShareModal}
        animationType="slide"
        onRequestClose={() => {
          if (!sharingID) {
            setShowShareModal(false);
          }
        }}
      >
        <View style={styles.modalScreen}>
          {/* Modal Header */}

          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              Share an Event
            </Text>

            <Pressable
              onPress={() =>
                setShowShareModal(false)
              }
              disabled={sharingID !== null}
            >
              <Ionicons
                name="close"
                size={25}
                color="#203326"
              />
            </Pressable>
          </View>

          <Text style={styles.modalSubtitle}>
            Select an existing published event
            to share with your community.
          </Text>

          {/* Search */}

          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search events..."
              placeholderTextColor="#8D97A6"
              returnKeyType="search"
              onSubmitEditing={() =>
                void handleSearch()
              }
            />

            <Pressable
              style={styles.searchButton}
              onPress={() =>
                void handleSearch()
              }
              disabled={searchLoading}
            >
              <Ionicons
                name="search"
                size={20}
                color="#FFFFFF"
              />
            </Pressable>
          </View>

          {!!searchError && (
            <Text style={styles.error}>
              {searchError}
            </Text>
          )}

          {/* Available Events */}

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={
              styles.modalList
            }
            keyboardShouldPersistTaps="handled"
          >
            {searchLoading ? (
              <ActivityIndicator
                size="large"
                color="#476F41"
                style={styles.searchLoader}
              />
            ) : selectableEvents.length === 0 ? (
              <Text style={styles.message}>
                No available events found.
              </Text>
            ) : (
              selectableEvents.map((event) => (
                <View
                  key={event.eventID}
                  style={styles.searchResult}
                >
                  <Text
                    style={styles.resultTitle}
                    numberOfLines={2}
                  >
                    {event.eventTitle ||
                      "Untitled Event"}
                  </Text>

                  <Text style={styles.resultDate}>
                    {formatDate(
                      event.eventStartTime
                    )}
                  </Text>

                  {!!event.eventLocation && (
                    <Text
                      style={styles.resultLocation}
                      numberOfLines={2}
                    >
                      {event.eventLocation}
                    </Text>
                  )}

                  <Pressable
                    style={styles.addButton}
                    onPress={() =>
                      void handleShareEvent(
                        event.eventID
                      )
                    }
                    disabled={
                      sharingID !== null
                    }
                  >
                    {sharingID ===
                    event.eventID ? (
                      <ActivityIndicator
                        color="#FFFFFF"
                      />
                    ) : (
                      <>
                        <Ionicons
                          name="add-circle-outline"
                          size={17}
                          color="#FFFFFF"
                        />

                        <Text
                          style={styles.addButtonText}
                        >
                          Share With Community
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              ))
            )}

            {hasMore && !searchLoading && (
              <Pressable
                style={styles.loadMoreButton}
                onPress={() =>
                  void handleLoadMore()
                }
                disabled={loadingMore}
              >
                <Text style={styles.loadMoreText}>
                  {loadingMore
                    ? "Loading..."
                    : "Load More Events"}
                </Text>
              </Pressable>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* ========================================
          Remove Confirmation Modal
      ======================================== */}

      <Modal
        visible={eventToRemove !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!removingID) {
            setEventToRemove(null);
          }
        }}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>
              Remove Event?
            </Text>

            <Text style={styles.confirmDescription}>
              Remove{" "}
              {eventToRemove?.eventTitle ||
                "this event"}{" "}
              from this community?
            </Text>

            <Text style={styles.confirmNote}>
              This will not delete the original
              event.
            </Text>

            <View style={styles.confirmActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() =>
                  setEventToRemove(null)
                }
                disabled={removingID !== null}
              >
                <Text style={styles.cancelText}>
                  Cancel
                </Text>
              </Pressable>

              <Pressable
                style={styles.confirmRemoveButton}
                onPress={() =>
                  void handleRemoveEvent()
                }
                disabled={removingID !== null}
              >
                <Text style={styles.confirmRemoveText}>
                  {removingID
                    ? "Removing..."
                    : "Remove"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  container: {
    width: "100%",
    backgroundColor: "#C7DDC9",
    borderRadius: 14,
    padding: 16,
    gap: 15,
  },

  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
  },

  headerText: {
    flex: 1,
    minWidth: 150,
  },

  heading: {
    color: "#203326",
    fontSize: 22,
    fontWeight: "800",
  },

  subtitle: {
    color: "#526854",
    fontSize: 13,
    marginTop: 6,
    lineHeight: 20,
  },

  shareButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "#476F41",
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },

  shareButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },

  refreshButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 6,
  },

  refreshText: {
    color: "#476F41",
    fontSize: 13,
    fontWeight: "700",
  },

  error: {
    color: "#B42318",
    fontSize: 13,
    lineHeight: 19,
  },

  center: {
    alignItems: "center",
    paddingVertical: 35,
    gap: 14,
  },

  message: {
    color: "#63715F",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },

  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 35,
    gap: 12,
  },

  emptyTitle: {
    color: "#203326",
    fontSize: 17,
    fontWeight: "800",
  },

  eventList: {
    gap: 16,
  },

  eventItem: {
    width: "100%",
    gap: 9,
  },

  removeButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9B4AE",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  removeText: {
    color: "#B42318",
    fontSize: 12,
    fontWeight: "800",
  },

  // ==================================================
  // Share Modal
  // ==================================================

  modalScreen: {
    flex: 1,
    backgroundColor: "#F6F8F3",
    paddingTop: 55,
    paddingHorizontal: 18,
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },

  modalTitle: {
    color: "#203326",
    fontSize: 25,
    fontWeight: "800",
  },

  modalSubtitle: {
    color: "#63715F",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 12,
    marginBottom: 22,
  },

  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },

  searchInput: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderColor: "#DCE5DF",
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    color: "#203326",
    fontSize: 14,
    paddingHorizontal: 14,
  },

  searchButton: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: "#476F41",
    alignItems: "center",
    justifyContent: "center",
  },

  modalScroll: {
    flex: 1,
  },

  modalList: {
    paddingBottom: 40,
    gap: 14,
  },

  searchLoader: {
    marginTop: 30,
  },

  searchResult: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE5DF",
    borderRadius: 12,
    padding: 16,
    gap: 9,
  },

  resultTitle: {
    color: "#203326",
    fontSize: 16,
    fontWeight: "800",
  },

  resultDate: {
    color: "#476F41",
    fontSize: 12,
    fontWeight: "700",
  },

  resultLocation: {
    color: "#718079",
    fontSize: 12,
  },

  addButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#476F41",
    borderRadius: 9,
    minHeight: 43,
    marginTop: 5,
    paddingHorizontal: 12,
  },

  addButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },

  loadMoreButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
    borderWidth: 1,
    borderColor: "#476F41",
    borderRadius: 9,
  },

  loadMoreText: {
    color: "#476F41",
    fontSize: 13,
    fontWeight: "800",
  },

  // ==================================================
  // Remove Confirmation
  // ==================================================

  confirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    paddingHorizontal: 22,
  },

  confirmCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 22,
    gap: 15,
  },

  confirmTitle: {
    color: "#203326",
    fontSize: 21,
    fontWeight: "800",
  },

  confirmDescription: {
    color: "#526854",
    fontSize: 14,
    lineHeight: 21,
  },

  confirmNote: {
    color: "#718079",
    fontSize: 12,
  },

  confirmActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },

  cancelButton: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#B9CDB6",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  cancelText: {
    color: "#476F41",
    fontSize: 13,
    fontWeight: "800",
  },

  confirmRemoveButton: {
    flex: 1,
    minHeight: 44,
    backgroundColor: "#B42318",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  confirmRemoveText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
});
