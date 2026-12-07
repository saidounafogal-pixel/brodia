export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  __InternalSupabase: { PostgrestVersion: "17.1" }
  public: {
    Tables: {
      activity_days: {
        Row: { day: string; user_id: string }
        Insert: { day?: string; user_id: string }
        Update: { day?: string; user_id?: string }
        Relationships: []
      }
      admin_logs: {
        Row: { action: string; admin_id: string | null; cible: string | null; created_at: string; details: Json | null; id: string }
        Insert: { action: string; admin_id?: string | null; cible?: string | null; created_at?: string; details?: Json | null; id?: string }
        Update: { action?: string; admin_id?: string | null; cible?: string | null; created_at?: string; details?: Json | null; id?: string }
        Relationships: []
      }
      ai_calls: {
        Row: { created_at: string; design_id: string | null; duration_ms: number | null; error: string | null; id: string; input_tokens: number; kind: string; model: string; ok: boolean; output_tokens: number; user_id: string | null }
        Insert: { created_at?: string; design_id?: string | null; duration_ms?: number | null; error?: string | null; id?: string; input_tokens?: number; kind: string; model: string; ok?: boolean; output_tokens?: number; user_id?: string | null }
        Update: { created_at?: string; design_id?: string | null; duration_ms?: number | null; error?: string | null; id?: string; input_tokens?: number; kind?: string; model?: string; ok?: boolean; output_tokens?: number; user_id?: string | null }
        Relationships: []
      }
      app_settings: {
        Row: { key: string; updated_at: string; value: Json }
        Insert: { key: string; updated_at?: string; value: Json }
        Update: { key?: string; updated_at?: string; value?: Json }
        Relationships: []
      }
      credit_ledger: {
        Row: { created_at: string; delta: number; design_id: string | null; id: string; reason: string; ref: string | null; user_id: string }
        Insert: { created_at?: string; delta: number; design_id?: string | null; id?: string; reason: string; ref?: string | null; user_id: string }
        Update: { created_at?: string; delta?: number; design_id?: string | null; id?: string; reason?: string; ref?: string | null; user_id?: string }
        Relationships: []
      }
      designs: {
        Row: { corrections: number; created_at: string; credit_refunded: boolean; dst_path: string | null; exp_path: string | null; height_mm: number | null; id: string; plan: Json | null; points: number | null; preview_path: string | null; source_path: string | null; stats: Json | null; status: string; threads: Json | null; title: string; updated_at: string; user_id: string; width_mm: number | null }
        Insert: { corrections?: number; created_at?: string; credit_refunded?: boolean; dst_path?: string | null; exp_path?: string | null; height_mm?: number | null; id?: string; plan?: Json | null; points?: number | null; preview_path?: string | null; source_path?: string | null; stats?: Json | null; status?: string; threads?: Json | null; title?: string; updated_at?: string; user_id: string; width_mm?: number | null }
        Update: { corrections?: number; created_at?: string; credit_refunded?: boolean; dst_path?: string | null; exp_path?: string | null; height_mm?: number | null; id?: string; plan?: Json | null; points?: number | null; preview_path?: string | null; source_path?: string | null; stats?: Json | null; status?: string; threads?: Json | null; title?: string; updated_at?: string; user_id?: string; width_mm?: number | null }
        Relationships: []
      }
      profiles: {
        Row: { atelier: string | null; country: string | null; first_name: string | null; last_name: string | null; city: string | null; created_at: string; credits: number; full_name: string | null; id: string; phone: string | null; updated_at: string }
        Insert: { atelier?: string | null; country?: string | null; first_name?: string | null; last_name?: string | null; city?: string | null; created_at?: string; credits?: number; full_name?: string | null; id: string; phone?: string | null; updated_at?: string }
        Update: { atelier?: string | null; country?: string | null; first_name?: string | null; last_name?: string | null; city?: string | null; created_at?: string; credits?: number; full_name?: string | null; id?: string; phone?: string | null; updated_at?: string }
        Relationships: []
      }
      catalogue_items: {
        Row: { id: string; slug: string; title: string; description: string | null; category: string; tags: string[]; price_credits: number; width_mm: number | null; height_mm: number | null; points: number | null; threads: Json | null; stats: Json | null; fabric: string | null; preview_path: string | null; dst_path: string | null; exp_path: string | null; published: boolean; featured: boolean; sort_order: number; sales_count: number; source_design_id: string | null; created_by: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; slug: string; title: string; description?: string | null; category?: string; tags?: string[]; price_credits?: number; width_mm?: number | null; height_mm?: number | null; points?: number | null; threads?: Json | null; stats?: Json | null; fabric?: string | null; preview_path?: string | null; dst_path?: string | null; exp_path?: string | null; published?: boolean; featured?: boolean; sort_order?: number; sales_count?: number; source_design_id?: string | null; created_by?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; slug?: string; title?: string; description?: string | null; category?: string; tags?: string[]; price_credits?: number; width_mm?: number | null; height_mm?: number | null; points?: number | null; threads?: Json | null; stats?: Json | null; fabric?: string | null; preview_path?: string | null; dst_path?: string | null; exp_path?: string | null; published?: boolean; featured?: boolean; sort_order?: number; sales_count?: number; source_design_id?: string | null; created_by?: string | null; created_at?: string; updated_at?: string }
        Relationships: []
      }
      catalogue_sources: {
        Row: { item_id: string; plan: Json; width_mm: number }
        Insert: { item_id: string; plan: Json; width_mm: number }
        Update: { item_id?: string; plan?: Json; width_mm?: number }
        Relationships: []
      }
      purchases: {
        Row: { id: string; user_id: string; item_id: string; price_credits: number; created_at: string }
        Insert: { id?: string; user_id: string; item_id: string; price_credits: number; created_at?: string }
        Update: { id?: string; user_id?: string; item_id?: string; price_credits?: number; created_at?: string }
        Relationships: []
      }
      credit_packs: {
        Row: { code: string; name: string; credits: number; price_xof: number; chariow_product_id: string | null; highlight: boolean; active: boolean; sort_order: number }
        Insert: { code: string; name: string; credits: number; price_xof: number; chariow_product_id?: string | null; highlight?: boolean; active?: boolean; sort_order?: number }
        Update: { code?: string; name?: string; credits?: number; price_xof?: number; chariow_product_id?: string | null; highlight?: boolean; active?: boolean; sort_order?: number }
        Relationships: []
      }
      orders: {
        Row: { id: string; user_id: string; pack_code: string; credits: number; amount_xof: number; customer_email: string | null; status: string; chariow_sale_id: string | null; paid_amount_xof: number | null; note: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; user_id: string; pack_code: string; credits: number; amount_xof: number; customer_email?: string | null; status?: string; chariow_sale_id?: string | null; paid_amount_xof?: number | null; note?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; user_id?: string; pack_code?: string; credits?: number; amount_xof?: number; customer_email?: string | null; status?: string; chariow_sale_id?: string | null; paid_amount_xof?: number | null; note?: string | null; created_at?: string; updated_at?: string }
        Relationships: []
      }
      processed_sales: {
        Row: { chariow_sale_id: string; outcome: string; created_at: string }
        Insert: { chariow_sale_id: string; outcome: string; created_at?: string }
        Update: { chariow_sale_id?: string; outcome?: string; created_at?: string }
        Relationships: []
      }
      payments: {
        Row: { id: string; provider: string; provider_ref: string; user_id: string | null; order_id: string | null; amount_xof: number; credits: number; status: string; created_at: string }
        Insert: { id?: string; provider: string; provider_ref: string; user_id?: string | null; order_id?: string | null; amount_xof: number; credits: number; status?: string; created_at?: string }
        Update: { id?: string; provider?: string; provider_ref?: string; user_id?: string | null; order_id?: string | null; amount_xof?: number; credits?: number; status?: string; created_at?: string }
        Relationships: []
      }
      webhook_raw_logs: {
        Row: { id: string; source: string; payload: Json | null; extracted_sale_id: string | null; needs_manual_review: boolean; note: string | null; created_at: string }
        Insert: { id?: string; source: string; payload?: Json | null; extracted_sale_id?: string | null; needs_manual_review?: boolean; note?: string | null; created_at?: string }
        Update: { id?: string; source?: string; payload?: Json | null; extracted_sale_id?: string | null; needs_manual_review?: boolean; note?: string | null; created_at?: string }
        Relationships: []
      }
      user_roles: {
        Row: { id: string; role: Database["public"]["Enums"]["app_role"]; user_id: string }
        Insert: { id?: string; role: Database["public"]["Enums"]["app_role"]; user_id: string }
        Update: { id?: string; role?: Database["public"]["Enums"]["app_role"]; user_id?: string }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      admin_stats: { Args: { p_days?: number }; Returns: Json }
      touch_activity: { Args: Record<PropertyKey, never>; Returns: undefined }
      has_role: { Args: { _role: Database["public"]["Enums"]["app_role"]; _user_id: string }; Returns: boolean }
      refund_design: { Args: { _design_id: string }; Returns: undefined }
      buy_item: { Args: { _user_id: string; _item_id: string }; Returns: string }
      add_credits: { Args: { _user_id: string; _delta: number; _reason: string; _ref: string }; Returns: undefined }
      start_design: { Args: { _title: string; _user_id: string; _width_mm: number }; Returns: string }
    }
    Enums: { app_role: "admin" | "user" }
    CompositeTypes: { [_ in never]: never }
  }
}
