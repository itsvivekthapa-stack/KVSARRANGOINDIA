export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          created_at: string
          details: string | null
          id: string
          user_id: string | null
          user_name: string | null
        }
        Insert: {
          action: string
          created_at?: string
          details?: string | null
          id?: string
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: string | null
          id?: string
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      arrangement_drafts: {
        Row: {
          arrangement_id: string
          base_run_id: string | null
          created_at: string
          created_by: string
          created_by_name: string | null
          diff: Json
          id: string
          payload: Json
          status: string
          updated_at: string
        }
        Insert: {
          arrangement_id: string
          base_run_id?: string | null
          created_at?: string
          created_by: string
          created_by_name?: string | null
          diff?: Json
          id?: string
          payload: Json
          status?: string
          updated_at?: string
        }
        Update: {
          arrangement_id?: string
          base_run_id?: string | null
          created_at?: string
          created_by?: string
          created_by_name?: string | null
          diff?: Json
          id?: string
          payload?: Json
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "arrangement_drafts_arrangement_id_fkey"
            columns: ["arrangement_id"]
            isOneToOne: false
            referencedRelation: "arrangements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arrangement_drafts_base_run_id_fkey"
            columns: ["base_run_id"]
            isOneToOne: false
            referencedRelation: "arrangement_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      arrangement_runs: {
        Row: {
          arrangement_date: string
          assignments: Json
          cells: Json
          created_at: string
          day: string
          generated_by: string | null
          generated_by_name: string | null
          id: string
          period_count: number
          updated_at: string
        }
        Insert: {
          arrangement_date: string
          assignments?: Json
          cells?: Json
          created_at?: string
          day: string
          generated_by?: string | null
          generated_by_name?: string | null
          id?: string
          period_count?: number
          updated_at?: string
        }
        Update: {
          arrangement_date?: string
          assignments?: Json
          cells?: Json
          created_at?: string
          day?: string
          generated_by?: string | null
          generated_by_name?: string | null
          id?: string
          period_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      arrangements: {
        Row: {
          arrangement_date: string
          edit_count: number
          file_type: string
          file_url: string
          id: string
          last_edited_at: string | null
          last_edited_by: string | null
          last_edited_by_name: string | null
          notes: string | null
          run_id: string | null
          scheduled_publish_at: string | null
          status: string
          title: string
          uploaded_at: string
          uploaded_by: string | null
          uploaded_by_name: string | null
        }
        Insert: {
          arrangement_date?: string
          edit_count?: number
          file_type?: string
          file_url: string
          id?: string
          last_edited_at?: string | null
          last_edited_by?: string | null
          last_edited_by_name?: string | null
          notes?: string | null
          run_id?: string | null
          scheduled_publish_at?: string | null
          status?: string
          title: string
          uploaded_at?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Update: {
          arrangement_date?: string
          edit_count?: number
          file_type?: string
          file_url?: string
          id?: string
          last_edited_at?: string | null
          last_edited_by?: string | null
          last_edited_by_name?: string | null
          notes?: string | null
          run_id?: string | null
          scheduled_publish_at?: string | null
          status?: string
          title?: string
          uploaded_at?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "arrangements_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "arrangement_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          access_note: string | null
          access_requested_at: string | null
          access_reviewed_at: string | null
          access_status: string
          avatar_url: string | null
          banner_url: string | null
          created_at: string
          email: string
          id: string
          last_login: string | null
          name: string
          rejection_reason: string | null
          tagline: string | null
        }
        Insert: {
          access_note?: string | null
          access_requested_at?: string | null
          access_reviewed_at?: string | null
          access_status?: string
          avatar_url?: string | null
          banner_url?: string | null
          created_at?: string
          email: string
          id: string
          last_login?: string | null
          name?: string
          rejection_reason?: string | null
          tagline?: string | null
        }
        Update: {
          access_note?: string | null
          access_requested_at?: string | null
          access_reviewed_at?: string | null
          access_status?: string
          avatar_url?: string | null
          banner_url?: string | null
          created_at?: string
          email?: string
          id?: string
          last_login?: string | null
          name?: string
          rejection_reason?: string | null
          tagline?: string | null
        }
        Relationships: []
      }
      teacher_aliases: {
        Row: {
          alias: string
          canonical_name: string
          created_at: string
          id: string
        }
        Insert: {
          alias: string
          canonical_name: string
          created_at?: string
          id?: string
        }
        Update: {
          alias?: string
          canonical_name?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      teachers: {
        Row: {
          created_at: string
          designation: string | null
          honorific: string | null
          id: string
          name: string
          schedule: Json
          sort_order: number
          updated_at: string
          version_id: string
        }
        Insert: {
          created_at?: string
          designation?: string | null
          honorific?: string | null
          id?: string
          name: string
          schedule?: Json
          sort_order?: number
          updated_at?: string
          version_id: string
        }
        Update: {
          created_at?: string
          designation?: string | null
          honorific?: string | null
          id?: string
          name?: string
          schedule?: Json
          sort_order?: number
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teachers_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "timetable_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_versions: {
        Row: {
          days: string[]
          id: string
          is_active: boolean
          label: string
          notes: string | null
          period_count: number
          raw_sheets: Json
          uploaded_at: string
          uploaded_by: string | null
          uploaded_by_name: string | null
        }
        Insert: {
          days: string[]
          id?: string
          is_active?: boolean
          label: string
          notes?: string | null
          period_count: number
          raw_sheets?: Json
          uploaded_at?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Update: {
          days?: string[]
          id?: string
          is_active?: boolean
          label?: string
          notes?: string | null
          period_count?: number
          raw_sheets?: Json
          uploaded_at?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      weekly_sub_count: {
        Row: {
          id: string
          sub_periods_count: number
          teacher_id: string
          teacher_name: string
          updated_at: string
          week_start: string
        }
        Insert: {
          id?: string
          sub_periods_count?: number
          teacher_id: string
          teacher_name: string
          updated_at?: string
          week_start: string
        }
        Update: {
          id?: string
          sub_periods_count?: number
          teacher_id?: string
          teacher_name?: string
          updated_at?: string
          week_start?: string
        }
        Relationships: []
      }
      weekly_sub_ledger: {
        Row: {
          arrangement_date: string
          id: string
          period: number
          teacher_id: string
        }
        Insert: {
          arrangement_date: string
          id?: string
          period: number
          teacher_id: string
        }
        Update: {
          arrangement_date?: string
          id?: string
          period?: number
          teacher_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_weekly_sub_counts: {
        Args: { _date: string; _entries: Json }
        Returns: number
      }
      discard_arrangement_draft: {
        Args: { _draft_id: string }
        Returns: undefined
      }
      find_profile_for_recovery: {
        Args: { _email: string }
        Returns: {
          avatar_url: string
          email: string
          id: string
          name: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      open_arrangement_draft: {
        Args: { _arrangement_id: string }
        Returns: string
      }
      publish_arrangement_draft: {
        Args: {
          _diff: Json
          _draft_id: string
          _new_file_type: string
          _new_file_url: string
          _new_payload: Json
        }
        Returns: string
      }
      publish_due_arrangements: { Args: never; Returns: number }
      reject_admin_access: {
        Args: { _reason: string; _target: string }
        Returns: undefined
      }
      request_admin_access: { Args: { _note: string }; Returns: undefined }
      reset_weekly_sub_counts: {
        Args: { _teacher_id: string; _week_start: string }
        Returns: number
      }
      set_user_role: {
        Args: {
          _new_role: Database["public"]["Enums"]["app_role"]
          _target: string
        }
        Returns: undefined
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      text2ltree: { Args: { "": string }; Returns: unknown }
    }
    Enums: {
      app_role: "super_admin" | "admin" | "pending_admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["super_admin", "admin", "pending_admin"],
    },
  },
} as const
