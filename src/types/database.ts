export type PrayerTime = "dhuhr" | "asr";
export type GroupVisibility = "public" | "private" | "solo";
export type JoinMode = "instant" | "approval";
export type JoinRequestStatus = "pending" | "approved" | "rejected" | "cancelled";
export type GroupStatus = "active" | "completed" | "cancelled";
export type MemberRole = "creator" | "member";

export interface Profile {
  id: string;
  full_name: string;
  country_code: string;
  phone?: string | null;
  completed_count: number;
  rating_sum?: number;
  rating_count?: number;
  avatar_url: string | null;
  created_at: string;
}

export interface RobaeyaGroup {
  id: string;
  creator_id: string;
  event_date: string; // YYYY-MM-DD
  prayer_time: PrayerTime;
  mosque_name: string;
  mosque_address: string | null;
  mosque_osm_id: string;
  mosque_lat: number;
  mosque_lng: number;
  max_members: number;
  visibility: GroupVisibility;
  join_mode?: JoinMode;
  invite_code: string | null;
  description: string | null;
  status: GroupStatus;
  close_reminder_sent_at?: string | null;
  created_at: string;
}

export interface NearbyGroupItem {
  id: string;
  creator_id: string;
  creator_name: string;
  creator_completed_count: number;
  creator_rating_avg?: number;
  creator_rating_count?: number;
  event_date: string;
  prayer_time: PrayerTime;
  mosque_name: string;
  mosque_address: string | null;
  mosque_lat: number;
  mosque_lng: number;
  max_members: number;
  member_count: number;
  join_mode?: JoinMode;
  description: string | null;
  distance_km: number;
  created_at: string;
}

export interface GroupMemberWithProfile {
  group_id: string;
  user_id: string;
  role: MemberRole;
  joined_at: string;
  profile: {
    id: string;
    full_name: string;
    completed_count?: number;
    rating_sum?: number;
    rating_count?: number;
    phone?: string | null;
    avatar_url: string | null;
  } | null;
}

export interface GroupCommentWithProfile {
  id: string;
  group_id: string;
  user_id: string;
  body: string;
  created_at: string;
  profile: {
    id: string;
    full_name: string;
    completed_count?: number;
    rating_sum?: number;
    rating_count?: number;
    phone?: string | null;
    avatar_url: string | null;
  } | null;
}

export interface MosqueOption {
  osmId: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
}

export interface AppNotification {
  id: string;
  user_id: string;
  group_id: string | null;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface ActiveGroupSummary {
  id: string;
  event_date: string;
  prayer_time: PrayerTime;
  mosque_name: string;
  mosque_address: string | null;
  max_members: number;
  visibility: GroupVisibility;
  role: MemberRole;
  member_count: number;
}

export interface GroupJoinRequestWithProfile {
  id: string;
  group_id: string;
  user_id: string;
  status: JoinRequestStatus;
  created_at: string;
  profile: {
    id: string;
    full_name: string;
    completed_count?: number;
    rating_sum?: number;
    rating_count?: number;
    phone?: string | null;
    avatar_url: string | null;
  } | null;
}

export interface MyJoinRequestItem {
  id: string;
  group_id: string;
  status: JoinRequestStatus;
  created_at: string;
  group: {
    id: string;
    mosque_name: string;
    mosque_address: string | null;
    event_date: string;
    prayer_time: PrayerTime;
    status: GroupStatus;
  } | null;
}

export interface GroupMySubmittedRating {
  ratee_id: string;
  rating: number;
  is_anonymous: boolean;
  created_at: string;
}

export interface GroupReceivedRating {
  id: string;
  rating: number;
  is_anonymous: boolean;
  rater_name: string | null;
  created_at: string;
}

export type FeedbackCategory = "bug" | "feature" | "abuse";
export type FeedbackStatus = "new" | "reviewed" | "resolved";

export interface UserFeedbackItem {
  id: string;
  user_id?: string;
  category: FeedbackCategory;
  subject: string;
  message: string;
  status: FeedbackStatus;
  page_path: string | null;
  created_at: string;
}
