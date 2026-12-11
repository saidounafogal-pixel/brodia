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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      activity_days: {
        Row: {
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day?: string
          user_id: string
        }
        Update: {
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_logs: {
        Row: {
          action: string
          admin_id: string | null
          cible: string | null
          created_at: string
          details: Json | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id?: string | null
          cible?: string | null
          created_at?: string
          details?: Json | null
          id?: string
        }
        Update: {
          action?: string
          admin_id?: string | null
          cible?: string | null
          created_at?: string
          details?: Json | null
          id?: string
        }
        Relationships: []
      }
      ai_calls: {
        Row: {
          cost_usd: number | null
          created_at: string
          design_id: string | null
          duration_ms: number | null
          error: string | null
          id: string
          input_tokens: number
          kind: string
          model: string
          ok: boolean
          output_tokens: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cost_usd?: number | null
          created_at?: string
          design_id?: string | null
          duration_ms?: number | null
          error?: string | null
          id?: string
          input_tokens?: number
          kind: string
          model: string
          ok?: boolean
          output_tokens?: number
          user_id?: string | null
        }
        Update: {
          cost_usd?: number | null
          created_at?: string
          design_id?: string | null
          duration_ms?: number | null
          error?: string | null
          id?: string
          input_tokens?: number
          kind?: string
          model?: string
          ok?: boolean
          output_tokens?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_calls_design_id_fkey"
            columns: ["design_id"]
            isOneToOne: false
            referencedRelation: "designs"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      catalogue_items: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          dst_path: string | null
          exp_path: string | null
          fabric: string | null
          featured: boolean
          height_mm: number | null
          id: string
          points: number | null
          preview_path: string | null
          price_credits: number
          published: boolean
          sales_count: number
          slug: string
          sort_order: number
          source_design_id: string | null
          stats: Json | null
          tags: string[]
          threads: Json | null
          title: string
          updated_at: string
          width_mm: number | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          dst_path?: string | null
          exp_path?: string | null
          fabric?: string | null
          featured?: boolean
          height_mm?: number | null
          id?: string
          points?: number | null
          preview_path?: string | null
          price_credits?: number
          published?: boolean
          sales_count?: number
          slug: string
          sort_order?: number
          source_design_id?: string | null
          stats?: Json | null
          tags?: string[]
          threads?: Json | null
          title: string
          updated_at?: string
          width_mm?: number | null
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          dst_path?: string | null
          exp_path?: string | null
          fabric?: string | null
          featured?: boolean
          height_mm?: number | null
          id?: string
          points?: number | null
          preview_path?: string | null
          price_credits?: number
          published?: boolean
          sales_count?: number
          slug?: string
          sort_order?: number
          source_design_id?: string | null
          stats?: Json | null
          tags?: string[]
          threads?: Json | null
          title?: string
          updated_at?: string
          width_mm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "catalogue_items_source_design_id_fkey"
            columns: ["source_design_id"]
            isOneToOne: false
            referencedRelation: "designs"
            referencedColumns: ["id"]
          },
        ]
      }
      catalogue_sources: {
        Row: {
          item_id: string
          plan: NonNullable<Json>
          width_mm: number
        }
        ComputedFields: never
        Insert: {
          item_id: string
          plan: NonNullable<Json>
          width_mm: number
        }
        Update: {
          item_id?: string
          plan?: NonNullable<Json>
          width_mm?: number
        }
        Relationships: [
          {
            foreignKeyName: "catalogue_sources_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "catalogue_items"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_ledger: {
        Row: {
          created_at: string
          delta: number
          design_id: string | null
          id: string
          reason: string
          ref: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          design_id?: string | null
          id?: string
          reason: string
          ref?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          design_id?: string | null
          id?: string
          reason?: string
          ref?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_ledger_design_id_fkey"
            columns: ["design_id"]
            isOneToOne: false
            referencedRelation: "designs"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_packs: {
        Row: {
          active: boolean
          chariow_product_id: string | null
          code: string
          credits: number
          highlight: boolean
          name: string
          price_xof: number
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          chariow_product_id?: string | null
          code: string
          credits: number
          highlight?: boolean
          name: string
          price_xof: number
          sort_order?: number
        }
        Update: {
          active?: boolean
          chariow_product_id?: string | null
          code?: string
          credits?: number
          highlight?: boolean
          name?: string
          price_xof?: number
          sort_order?: number
        }
        Relationships: []
      }
      design_retours: {
        Row: {
          commentaire: string | null
          created_at: string
          defaut: string | null
          design_id: string
          reussi: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          commentaire?: string | null
          created_at?: string
          defaut?: string | null
          design_id: string
          reussi: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          commentaire?: string | null
          created_at?: string
          defaut?: string | null
          design_id?: string
          reussi?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "design_retours_design_id_fkey"
            columns: ["design_id"]
            isOneToOne: true
            referencedRelation: "designs"
            referencedColumns: ["id"]
          },
        ]
      }
      designs: {
        Row: {
          corrections: number
          cout_usd: number | null
          created_at: string
          credit_refunded: boolean
          dst_path: string | null
          exp_path: string | null
          height_mm: number | null
          id: string
          paye: boolean
          plan: Json | null
          points: number | null
          preview_path: string | null
          prix_credits: number | null
          source_path: string | null
          stats: Json | null
          status: string
          threads: Json | null
          title: string
          updated_at: string
          user_id: string
          width_mm: number | null
        }
        ComputedFields: never
        Insert: {
          corrections?: number
          cout_usd?: number | null
          created_at?: string
          credit_refunded?: boolean
          dst_path?: string | null
          exp_path?: string | null
          height_mm?: number | null
          id?: string
          paye?: boolean
          plan?: Json | null
          points?: number | null
          preview_path?: string | null
          prix_credits?: number | null
          source_path?: string | null
          stats?: Json | null
          status?: string
          threads?: Json | null
          title?: string
          updated_at?: string
          user_id: string
          width_mm?: number | null
        }
        Update: {
          corrections?: number
          cout_usd?: number | null
          created_at?: string
          credit_refunded?: boolean
          dst_path?: string | null
          exp_path?: string | null
          height_mm?: number | null
          id?: string
          paye?: boolean
          plan?: Json | null
          points?: number | null
          preview_path?: string | null
          prix_credits?: number | null
          source_path?: string | null
          stats?: Json | null
          status?: string
          threads?: Json | null
          title?: string
          updated_at?: string
          user_id?: string
          width_mm?: number | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          amount_xof: number
          chariow_sale_id: string | null
          created_at: string
          credits: number
          customer_email: string | null
          id: string
          note: string | null
          pack_code: string
          paid_amount_xof: number | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_xof: number
          chariow_sale_id?: string | null
          created_at?: string
          credits: number
          customer_email?: string | null
          id?: string
          note?: string | null
          pack_code: string
          paid_amount_xof?: number | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_xof?: number
          chariow_sale_id?: string | null
          created_at?: string
          credits?: number
          customer_email?: string | null
          id?: string
          note?: string | null
          pack_code?: string
          paid_amount_xof?: number | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_pack_code_fkey"
            columns: ["pack_code"]
            isOneToOne: false
            referencedRelation: "credit_packs"
            referencedColumns: ["code"]
          },
        ]
      }
      payments: {
        Row: {
          amount_xof: number
          created_at: string
          credits: number
          id: string
          order_id: string | null
          provider: string
          provider_ref: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_xof: number
          created_at?: string
          credits: number
          id?: string
          order_id?: string | null
          provider: string
          provider_ref: string
          status?: string
          user_id?: string | null
        }
        Update: {
          amount_xof?: number
          created_at?: string
          credits?: number
          id?: string
          order_id?: string | null
          provider?: string
          provider_ref?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      processed_sales: {
        Row: {
          chariow_sale_id: string
          created_at: string
          outcome: string
        }
        ComputedFields: never
        Insert: {
          chariow_sale_id: string
          created_at?: string
          outcome: string
        }
        Update: {
          chariow_sale_id?: string
          created_at?: string
          outcome?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          atelier: string | null
          city: string | null
          country: string | null
          created_at: string
          credits: number
          first_name: string | null
          full_name: string | null
          id: string
          last_name: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          atelier?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          credits?: number
          first_name?: string | null
          full_name?: string | null
          id: string
          last_name?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          atelier?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          credits?: number
          first_name?: string | null
          full_name?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      purchases: {
        Row: {
          created_at: string
          id: string
          item_id: string
          price_credits: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          price_credits: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          price_credits?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalogue_items"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          author_id: string
          body: string
          created_at: string
          from_admin: boolean
          id: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          from_admin?: boolean
          id?: string
          ticket_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          from_admin?: boolean
          id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          admin_unread: boolean
          category: string
          context: NonNullable<Json>
          created_at: string
          id: string
          last_message_at: string
          status: string
          subject: string
          updated_at: string
          user_id: string
          user_unread: boolean
        }
        ComputedFields: never
        Insert: {
          admin_unread?: boolean
          category: string
          context?: NonNullable<Json>
          created_at?: string
          id?: string
          last_message_at?: string
          status?: string
          subject: string
          updated_at?: string
          user_id: string
          user_unread?: boolean
        }
        Update: {
          admin_unread?: boolean
          category?: string
          context?: NonNullable<Json>
          created_at?: string
          id?: string
          last_message_at?: string
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
          user_unread?: boolean
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      webhook_raw_logs: {
        Row: {
          created_at: string
          extracted_sale_id: string | null
          id: string
          needs_manual_review: boolean
          note: string | null
          payload: Json | null
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          extracted_sale_id?: string | null
          id?: string
          needs_manual_review?: boolean
          note?: string | null
          payload?: Json | null
          source: string
        }
        Update: {
          created_at?: string
          extracted_sale_id?: string | null
          id?: string
          needs_manual_review?: boolean
          note?: string | null
          payload?: Json | null
          source?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_credits: {
        Args: {
          _delta: number
          _reason: string
          _ref: string
          _user_id: string
        }
        Returns: undefined
      }
      admin_stats: { Args: { p_days?: number }; Returns: Json }
      admin_stats_base: { Args: { p_days?: number }; Returns: Json }
      buy_item: {
        Args: { _item_id: string; _user_id: string }
        Returns: string
      }
      facturer_design: {
        Args: { _cout_usd: number; _design_id: string; _prix: number }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      lire_notifications: { Args: { _id?: string }; Returns: undefined }
      notifier: {
        Args: { _corps: string; _lien: string; _titre: string; _user: string }
        Returns: undefined
      }
      notifier_admins: {
        Args: { _corps: string; _lien: string; _titre: string }
        Returns: undefined
      }
      refund_design: { Args: { _design_id: string }; Returns: undefined }
      start_design: {
        Args: { _title: string; _user_id: string; _width_mm: number }
        Returns: string
      }
      touch_activity: { Args: Record<PropertyKey, never>; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
