export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  __InternalSupabase: { PostgrestVersion: "17.1" }
  public: {
    Tables: {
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
        Row: { atelier: string | null; city: string | null; created_at: string; credits: number; full_name: string | null; id: string; phone: string | null; updated_at: string }
        Insert: { atelier?: string | null; city?: string | null; created_at?: string; credits?: number; full_name?: string | null; id: string; phone?: string | null; updated_at?: string }
        Update: { atelier?: string | null; city?: string | null; created_at?: string; credits?: number; full_name?: string | null; id?: string; phone?: string | null; updated_at?: string }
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
      has_role: { Args: { _role: Database["public"]["Enums"]["app_role"]; _user_id: string }; Returns: boolean }
      refund_design: { Args: { _design_id: string }; Returns: undefined }
      start_design: { Args: { _title: string; _user_id: string; _width_mm: number }; Returns: string }
    }
    Enums: { app_role: "admin" | "user" }
    CompositeTypes: { [_ in never]: never }
  }
}
