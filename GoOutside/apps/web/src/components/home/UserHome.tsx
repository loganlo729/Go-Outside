import EventCalendar from "./EventCalendar";
import EventSummaryCard from "./EventSummaryCard";
import { createClient } from "../../lib/supabase/server";
import styles from "./UserHome.module.css";

export default async function UserHome() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const now = new Date().toISOString();

  let publishedCount = 0;
  let rsvpCount = 0;
  let activeCommunityCount = 0;
  let pendingRequestCount = 0;

  if (user) {
    // --------------------------------------------------
    // Upcoming Published Events
    // --------------------------------------------------

    const { count: createdCount, error: createdError } =
      await supabase
        .from("Event")
        .select("eventID", { count: "exact", head: true })
        .eq("userID", user.id)
        .eq("status", "publicActive")
        .gte("eventStartTime", now);

    if (createdError) {
      console.error("Failed to count created events:", createdError);
    }

    publishedCount = createdCount ?? 0;

    // --------------------------------------------------
    // Upcoming RSVP'd Events
    // --------------------------------------------------

    const { data: rsvps, error: rsvpError } = await supabase
      .from("RSVP")
      .select("eventID")
      .eq("userID", user.id)
      .eq("rsvpStatus", "going");

    if (rsvpError) {
      console.error("Failed to load RSVPs:", rsvpError);
    }

    const eventIDs = [
      ...new Set((rsvps ?? []).map((rsvp) => rsvp.eventID)),
    ];

    if (eventIDs.length > 0) {
      const { count, error } = await supabase
        .from("Event")
        .select("eventID", { count: "exact", head: true })
        .in("eventID", eventIDs)
        .eq("status", "publicActive")
        .gte("eventStartTime", now);

      if (error) {
        console.error("Failed to count RSVP events:", error);
      }

      rsvpCount = count ?? 0;
    }

    // --------------------------------------------------
    // Active Communities
    // --------------------------------------------------

    const { data: memberships, error: membershipError } =
      await supabase
        .from("CommunityMember")
        .select("communityID")
        .eq("userID", user.id);

    if (membershipError) {
      console.error(
        "Failed to load community memberships:",
        membershipError
      );
    }

    const communityIDs = [
      ...new Set(
        (memberships ?? []).map(
          (membership) => membership.communityID
        )
      ),
    ];

    let communityQuery = supabase
      .from("Community")
      .select("communityID", {
        count: "exact",
        head: true,
      })
      .eq("status", "publicActive");

    // Count owned and joined communities without duplicates.

    if (communityIDs.length > 0) {
      communityQuery = communityQuery.or(
        `ownerID.eq.${user.id},communityID.in.(${communityIDs.join(",")})`
      );
    } else {
      communityQuery = communityQuery.eq(
        "ownerID",
        user.id
      );
    }

    const {
      count: communityCount,
      error: communityError,
    } = await communityQuery;

    if (communityError) {
      console.error(
        "Failed to count active communities:",
        communityError
      );
    }

    activeCommunityCount = communityCount ?? 0;

    // --------------------------------------------------
    // Pending Community Join Requests
    // --------------------------------------------------

    const {
      count: requestCount,
      error: requestError,
    } = await supabase
      .from("CommunityJoinRequest")
      .select("requestID", {
        count: "exact",
        head: true,
      })
      .eq("userID", user.id)
      .eq("status", "pending");

    if (requestError) {
      console.error(
        "Failed to count pending community requests:",
        requestError
      );
    }

    pendingRequestCount = requestCount ?? 0;
  }

  return (
    <main className={styles.home}>
      <section className={styles.welcome}>
        <h1>Welcome Back!</h1>
        <p>Here's what's coming up!</p>
      </section>

      <section className={styles.summaryGrid}>
        <EventSummaryCard
          title="Upcoming Published Events"
          count={publishedCount}
          description="Events you're hosting"
          icon=""
        />

        <EventSummaryCard
          title="Upcoming RSVP'd Events"
          count={rsvpCount}
          description="Events you're attending"
          icon=""
        />

        <EventSummaryCard
          title="Active Communities"
          count={activeCommunityCount}
          description="Communities you belong to"
          icon=""
        />

        <EventSummaryCard
          title="Pending Join Requests"
          count={pendingRequestCount}
          description="Community requests awaiting approval"
          icon=""
        />
      </section>

      <section className={styles.calendarSection}>
        <EventCalendar />
      </section>
    </main>
  );
}