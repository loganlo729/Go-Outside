// --------------------------------------------------
// Event Record
// --------------------------------------------------

export type EventRecord = {
  eventID: string;
  userID: string;
  categoryID: string | null;
  eventTitle: string;
  eventDescription: string | null;
  eventStartTime: string | null;
  eventEndTime: string | null;
  eventLocation: string | null;
  eventCost: number | null;
  eventImageURL: string | null;
  isFeatured: boolean;
  status: string;
  createdDate: string;
  locationId: number | null;
};

// --------------------------------------------------
// Category Record
// --------------------------------------------------

export type CategoryRecord = {
  categoryID: string;
  categoryName: string;
};

// --------------------------------------------------
// Date Filter
// --------------------------------------------------

export type DateFilter =
  | "all"
  | "twoWeeks"
  | "month";
