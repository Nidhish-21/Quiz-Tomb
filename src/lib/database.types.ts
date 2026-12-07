/**
 * Hand-written Database type mirroring
 * supabase/migrations/20260101000000_init.sql and
 * supabase/migrations/20261128000000_player_auth.sql (SPEC §4 / §5).
 * It is the type source for every Supabase client in the app.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

interface DbEnumValues {
  sport_category: "cricket" | "football" | "kabaddi" | "athletics" | "fun_trivia";
  quiz_visibility: "draft" | "unlisted" | "public";
  cover_theme:
    | "court_green"
    | "stadium_night"
    | "saffron_flare"
    | "ocean_blue"
    | "midnight_purple"
    | "sunset_orange";
  room_status: "lobby" | "question" | "reveal" | "leaderboard" | "finished";
}

export interface Database {
  public: {
    Tables: {
      quizzes: {
        Row: {
          id: string;
          slug: string;
          title: string;
          description: string;
          category: DbEnumValues["sport_category"];
          cover_theme: DbEnumValues["cover_theme"];
          visibility: DbEnumValues["quiz_visibility"];
          auto_advance: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          published_at: string | null;
        };
        Insert: {
          id?: string;
          slug: string;
          title: string;
          description?: string;
          category?: DbEnumValues["sport_category"];
          cover_theme?: DbEnumValues["cover_theme"];
          visibility?: DbEnumValues["quiz_visibility"];
          auto_advance?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          published_at?: string | null;
        };
        Update: {
          id?: string;
          slug?: string;
          title?: string;
          description?: string;
          category?: DbEnumValues["sport_category"];
          cover_theme?: DbEnumValues["cover_theme"];
          visibility?: DbEnumValues["quiz_visibility"];
          auto_advance?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          published_at?: string | null;
        };
        Relationships: [];
      };
      questions: {
        Row: {
          id: string;
          quiz_id: string;
          position: number;
          prompt: string;
          image_url: string | null;
          options: Json;
          correct_index: number;
          explanation: string;
          timer_seconds: number;
          points_multiplier: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          quiz_id: string;
          position: number;
          prompt: string;
          image_url?: string | null;
          options: Json;
          correct_index: number;
          explanation?: string;
          timer_seconds?: number;
          points_multiplier?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          quiz_id?: string;
          position?: number;
          prompt?: string;
          image_url?: string | null;
          options?: Json;
          correct_index?: number;
          explanation?: string;
          timer_seconds?: number;
          points_multiplier?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "questions_quiz_id_fkey";
            columns: ["quiz_id"];
            referencedRelation: "quizzes";
            referencedColumns: ["id"];
          },
        ];
      };
      rooms: {
        Row: {
          id: string;
          code: string;
          quiz_id: string;
          status: DbEnumValues["room_status"];
          current_question_index: number;
          question_started_at: string | null;
          question_ends_at: string | null;
          revealed_at: string | null;
          version: number;
          created_at: string;
          started_at: string | null;
          finished_at: string | null;
          expires_at: string;
          auto_advance: boolean;
          show_answers: boolean;
          inter_question_seconds: number;
          question_seconds: number | null;
        };
        Insert: {
          id?: string;
          code: string;
          quiz_id: string;
          status?: DbEnumValues["room_status"];
          current_question_index?: number;
          question_started_at?: string | null;
          question_ends_at?: string | null;
          revealed_at?: string | null;
          version?: number;
          created_at?: string;
          started_at?: string | null;
          finished_at?: string | null;
          expires_at?: string;
          auto_advance?: boolean;
          show_answers?: boolean;
          inter_question_seconds?: number;
          question_seconds?: number | null;
        };
        Update: {
          id?: string;
          code?: string;
          quiz_id?: string;
          status?: DbEnumValues["room_status"];
          current_question_index?: number;
          question_started_at?: string | null;
          question_ends_at?: string | null;
          revealed_at?: string | null;
          version?: number;
          created_at?: string;
          started_at?: string | null;
          finished_at?: string | null;
          expires_at?: string;
          auto_advance?: boolean;
          show_answers?: boolean;
          inter_question_seconds?: number;
          question_seconds?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "rooms_quiz_id_fkey";
            columns: ["quiz_id"];
            referencedRelation: "quizzes";
            referencedColumns: ["id"];
          },
        ];
      };
      participants: {
        Row: {
          id: string;
          room_id: string;
          display_name: string;
          session_token: string;
          score: number;
          streak: number;
          best_streak: number;
          correct_count: number;
          answered_count: number;
          total_response_ms: number;
          joined_at: string;
          last_seen_at: string;
          user_id: string | null;
          kicked_at: string | null;
        };
        Insert: {
          id?: string;
          room_id: string;
          display_name: string;
          session_token?: string;
          score?: number;
          streak?: number;
          best_streak?: number;
          correct_count?: number;
          answered_count?: number;
          total_response_ms?: number;
          joined_at?: string;
          last_seen_at?: string;
          user_id?: string | null;
          kicked_at?: string | null;
        };
        Update: {
          id?: string;
          room_id?: string;
          display_name?: string;
          session_token?: string;
          score?: number;
          streak?: number;
          best_streak?: number;
          correct_count?: number;
          answered_count?: number;
          total_response_ms?: number;
          joined_at?: string;
          last_seen_at?: string;
          user_id?: string | null;
          kicked_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "participants_room_id_fkey";
            columns: ["room_id"];
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "participants_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      answers: {
        Row: {
          id: number;
          room_id: string;
          question_id: string;
          participant_id: string;
          selected_index: number;
          is_correct: boolean;
          response_ms: number;
          points_awarded: number;
          streak_bonus: number;
          created_at: string;
        };
        Insert: {
          id?: number;
          room_id: string;
          question_id: string;
          participant_id: string;
          selected_index: number;
          is_correct: boolean;
          response_ms: number;
          points_awarded?: number;
          streak_bonus?: number;
          created_at?: string;
        };
        Update: {
          id?: number;
          room_id?: string;
          question_id?: string;
          participant_id?: string;
          selected_index?: number;
          is_correct?: boolean;
          response_ms?: number;
          points_awarded?: number;
          streak_bonus?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "answers_room_id_fkey";
            columns: ["room_id"];
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "answers_question_id_fkey";
            columns: ["question_id"];
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "answers_participant_id_fkey";
            columns: ["participant_id"];
            referencedRelation: "participants";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      generate_room_code: {
        Args: Record<string, never>;
        Returns: string;
      };
      create_room: {
        Args: {
          p_quiz_id: string;
          p_auto_advance?: boolean | null;
          p_show_answers?: boolean;
          p_inter_question_seconds?: number;
          p_question_seconds?: number | null;
        };
        Returns: Database["public"]["Tables"]["rooms"]["Row"];
      };
      join_room: {
        Args: {
          p_code: string;
          p_display_name: string;
          p_user_id?: string | null;
          p_session_token?: string | null;
        };
        Returns: Json;
      };
      get_room_public: {
        Args: { p_code: string };
        Returns: Json;
      };
      get_room_snapshot: {
        Args: { p_code: string; p_session_token?: string | null };
        Returns: Json;
      };
      submit_answer: {
        Args: {
          p_code: string;
          p_session_token: string;
          p_question_id: string;
          p_selected_index: number;
        };
        Returns: Json;
      };
      advance_room: {
        Args: { p_code: string; p_expected_version: number; p_action: string };
        Returns: Json;
      };
      tick_room: {
        Args: { p_code: string };
        Returns: Json;
      };
      reorder_questions: {
        Args: { p_quiz_id: string; p_ordered_ids: string[] };
        Returns: undefined;
      };
      purge_expired_rooms: {
        Args: Record<string, never>;
        Returns: number;
      };
      is_room_topic: {
        Args: { p_topic: string };
        Returns: boolean;
      };
      is_valid_options: {
        Args: { p_options: Json };
        Returns: boolean;
      };
      assert_contiguous_positions: {
        Args: { p_quiz_id: string };
        Returns: undefined;
      };
    };
    Enums: DbEnumValues;
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

export type Db = Database;
export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type DbEnums = Database["public"]["Enums"];