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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      customers: {
        Row: {
          created_at: string
          emails: string[]
          extra_phones: string[]
          first_name: string
          id: string
          last_name: string
          marketing_consent: boolean
          marketing_consent_at: string | null
          name: string
          notes: string | null
          phone: string | null
          restaurant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emails?: string[]
          extra_phones?: string[]
          first_name?: string
          id?: string
          last_name?: string
          marketing_consent?: boolean
          marketing_consent_at?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          restaurant_id?: string | null
        }
        Update: {
          created_at?: string
          emails?: string[]
          extra_phones?: string[]
          first_name?: string
          id?: string
          last_name?: string
          marketing_consent?: boolean
          marketing_consent_at?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          restaurant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      reservation_reminder_logs: {
        Row: {
          channel: string
          created_at: string
          detail: string | null
          id: string
          operator_id: string
          outcome: string
          reservation_id: string
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          detail?: string | null
          id?: string
          operator_id: string
          outcome: string
          reservation_id: string
          restaurant_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          detail?: string | null
          id?: string
          operator_id?: string
          outcome?: string
          reservation_id?: string
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservation_reminder_logs_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_reminder_logs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations: {
        Row: {
          arrived: boolean
          barella_seats: number
          buffer_min: number | null
          cancellation_reason: string
          channel: string
          confirmation_status: string
          contact_email: string | null
          created_at: string
          created_by: string | null
          created_by_name: string
          customer_change_request: Json | null
          customer_id: string | null
          customer_notes: string
          date: string
          decided_at: string | null
          delay_notified: boolean
          deleted_at: string | null
          duration_min: number | null
          extra_barelle: number
          extra_sponde: number
          ha_posti_scomodi: boolean
          id: string
          is_new: boolean
          live_arrived_at: string | null
          live_departed_at: string | null
          management_token: string
          max_stay_until: string | null
          modification_reason: string
          modification_status: string
          morning_reminder_attempted_at: string | null
          morning_reminder_error: string | null
          morning_reminder_sent_at: string | null
          name: string
          no_show: boolean
          notes: string
          online_request_id: string | null
          outside: boolean
          people: number
          phone: string | null
          privacy_consent_at: string | null
          privacy_policy_url: string | null
          rejection_reason: string | null
          reminder_channel: string
          restaurant_id: string | null
          shift: string
          status: string
          table_ids: string[]
          tags: string[]
          tavolo_bloccato: boolean
          time: string
          updated_at: string | null
          updated_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          arrived?: boolean
          barella_seats?: number
          buffer_min?: number | null
          cancellation_reason?: string
          channel?: string
          confirmation_status?: string
          contact_email?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          customer_change_request?: Json | null
          customer_id?: string | null
          customer_notes?: string
          date: string
          decided_at?: string | null
          delay_notified?: boolean
          deleted_at?: string | null
          duration_min?: number | null
          extra_barelle?: number
          extra_sponde?: number
          ha_posti_scomodi?: boolean
          id?: string
          is_new?: boolean
          live_arrived_at?: string | null
          live_departed_at?: string | null
          management_token?: string
          max_stay_until?: string | null
          modification_reason?: string
          modification_status?: string
          morning_reminder_attempted_at?: string | null
          morning_reminder_error?: string | null
          morning_reminder_sent_at?: string | null
          name?: string
          no_show?: boolean
          notes?: string
          online_request_id?: string | null
          outside?: boolean
          people?: number
          phone?: string | null
          privacy_consent_at?: string | null
          privacy_policy_url?: string | null
          rejection_reason?: string | null
          reminder_channel?: string
          restaurant_id?: string | null
          shift: string
          status?: string
          table_ids?: string[]
          tags?: string[]
          tavolo_bloccato?: boolean
          time?: string
          updated_at?: string | null
          updated_by_name?: string | null
        }
        Update: {
          arrived?: boolean
          barella_seats?: number
          buffer_min?: number | null
          cancellation_reason?: string
          channel?: string
          confirmation_status?: string
          contact_email?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          customer_change_request?: Json | null
          customer_id?: string | null
          customer_notes?: string
          date?: string
          decided_at?: string | null
          delay_notified?: boolean
          deleted_at?: string | null
          duration_min?: number | null
          extra_barelle?: number
          extra_sponde?: number
          ha_posti_scomodi?: boolean
          id?: string
          is_new?: boolean
          live_arrived_at?: string | null
          live_departed_at?: string | null
          management_token?: string
          max_stay_until?: string | null
          modification_reason?: string
          modification_status?: string
          morning_reminder_attempted_at?: string | null
          morning_reminder_error?: string | null
          morning_reminder_sent_at?: string | null
          name?: string
          no_show?: boolean
          notes?: string
          online_request_id?: string | null
          outside?: boolean
          people?: number
          phone?: string | null
          privacy_consent_at?: string | null
          privacy_policy_url?: string | null
          rejection_reason?: string | null
          reminder_channel?: string
          restaurant_id?: string | null
          shift?: string
          status?: string
          table_ids?: string[]
          tags?: string[]
          tavolo_bloccato?: boolean
          time?: string
          updated_at?: string | null
          updated_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_ai_settings: {
        Row: {
          enabled: boolean
          encrypted_key: string | null
          provider: string
          restaurant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          encrypted_key?: string | null
          provider?: string
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          encrypted_key?: string | null
          provider?: string
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_ai_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_assignment_rules: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          parsed_logic: NonNullable<Json>
          raw_text: string
          restaurant_id: string
          rule_hash: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          parsed_logic?: NonNullable<Json>
          raw_text: string
          restaurant_id?: string
          rule_hash?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          parsed_logic?: NonNullable<Json>
          raw_text?: string
          restaurant_id?: string
          rule_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_assignment_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_delivery_settings: {
        Row: {
          encrypted_password: string | null
          restaurant_id: string
          settings: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          encrypted_password?: string | null
          restaurant_id: string
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          encrypted_password?: string | null
          restaurant_id?: string
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_delivery_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          id: string
          name: string
          restaurant_id: string
          role: string
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          id?: string
          name?: string
          restaurant_id: string
          role?: string
          token?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          id?: string
          name?: string
          restaurant_id?: string
          role?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_invites_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_members: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
          notes: string
          operational_role: string
          phone: string
          restaurant_id: string
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          notes?: string
          operational_role?: string
          phone?: string
          restaurant_id: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          notes?: string
          operational_role?: string
          phone?: string
          restaurant_id?: string
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_members_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_tables: {
        Row: {
          accoppiabile: boolean
          adatto_seduta_lunga: boolean
          allow_extras: boolean
          coperti_comodi: number
          coperti_max: number
          created_at: string
          id: string
          name: string
          no_join: string[]
          ordine_riempimento: number
          posti_scomodi_solo_in_unione: boolean
          restaurant_id: string | null
          room_id: string
          seats: number
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          accoppiabile?: boolean
          adatto_seduta_lunga?: boolean
          allow_extras?: boolean
          coperti_comodi?: number
          coperti_max?: number
          created_at?: string
          id?: string
          name: string
          no_join?: string[]
          ordine_riempimento?: number
          posti_scomodi_solo_in_unione?: boolean
          restaurant_id?: string | null
          room_id: string
          seats?: number
          x?: number
          y?: number
        }
        Update: {
          accoppiabile?: boolean
          adatto_seduta_lunga?: boolean
          allow_extras?: boolean
          coperti_comodi?: number
          coperti_max?: number
          created_at?: string
          id?: string
          name?: string
          no_join?: string[]
          ordine_riempimento?: number
          posti_scomodi_solo_in_unione?: boolean
          restaurant_id?: string | null
          room_id?: string
          seats?: number
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_tables_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_tables_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_whatsapp_settings: {
        Row: {
          created_at: string
          display_phone: string | null
          enabled: boolean
          encrypted_token: string | null
          phone_number_id: string | null
          restaurant_id: string
          template_language: string
          template_name: string | null
          updated_at: string
          updated_by: string | null
          waba_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_phone?: string | null
          enabled?: boolean
          encrypted_token?: string | null
          phone_number_id?: string | null
          restaurant_id: string
          template_language?: string
          template_name?: string | null
          updated_at?: string
          updated_by?: string | null
          waba_id?: string | null
        }
        Update: {
          created_at?: string
          display_phone?: string | null
          enabled?: boolean
          encrypted_token?: string | null
          phone_number_id?: string | null
          restaurant_id?: string
          template_language?: string
          template_name?: string | null
          updated_at?: string
          updated_by?: string | null
          waba_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_whatsapp_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          allow_same_day_online: boolean
          booking_email: string
          booking_email_override: boolean
          booking_phone_override: boolean
          booking_window_days: number
          contact_phone: string
          contact_whatsapp: string
          created_at: string
          custom_intro_text: string
          custom_privacy_url: string
          daily_summary_date: string | null
          daily_summary_enabled: boolean
          daily_summary_error: string | null
          daily_summary_sent_at: string | null
          double_shift_days: string[]
          enable_double_shift: boolean
          first_shift_duration_minutes: number
          id: string
          legal_name: string
          main_email: string
          main_phone: string
          main_whatsapp: string
          morning_reminder_enabled: boolean
          name: string
          no_show_tolerance_minutes: number
          notify_restaurant_on_confirmation: boolean
          online_config: NonNullable<Json>
          online_enabled: boolean
          online_turns_override: boolean
          privacy_email: string
          public_address: string
          public_logo_url: string
          registered_address: string
          reminder_default_channel: string
          schedule_exceptions: NonNullable<Json>
          settings: NonNullable<Json>
          tempo_riassetto_minuti: number
          timezone: string
          vat_number: string
          web_slug: string | null
          website_url: string
        }
        ComputedFields: never
        Insert: {
          allow_same_day_online?: boolean
          booking_email?: string
          booking_email_override?: boolean
          booking_phone_override?: boolean
          booking_window_days?: number
          contact_phone?: string
          contact_whatsapp?: string
          created_at?: string
          custom_intro_text?: string
          custom_privacy_url?: string
          daily_summary_date?: string | null
          daily_summary_enabled?: boolean
          daily_summary_error?: string | null
          daily_summary_sent_at?: string | null
          double_shift_days?: string[]
          enable_double_shift?: boolean
          first_shift_duration_minutes?: number
          id?: string
          legal_name?: string
          main_email?: string
          main_phone?: string
          main_whatsapp?: string
          morning_reminder_enabled?: boolean
          name: string
          no_show_tolerance_minutes?: number
          notify_restaurant_on_confirmation?: boolean
          online_config?: NonNullable<Json>
          online_enabled?: boolean
          online_turns_override?: boolean
          privacy_email?: string
          public_address?: string
          public_logo_url?: string
          registered_address?: string
          reminder_default_channel?: string
          schedule_exceptions?: NonNullable<Json>
          settings?: NonNullable<Json>
          tempo_riassetto_minuti?: number
          timezone?: string
          vat_number?: string
          web_slug?: string | null
          website_url?: string
        }
        Update: {
          allow_same_day_online?: boolean
          booking_email?: string
          booking_email_override?: boolean
          booking_phone_override?: boolean
          booking_window_days?: number
          contact_phone?: string
          contact_whatsapp?: string
          created_at?: string
          custom_intro_text?: string
          custom_privacy_url?: string
          daily_summary_date?: string | null
          daily_summary_enabled?: boolean
          daily_summary_error?: string | null
          daily_summary_sent_at?: string | null
          double_shift_days?: string[]
          enable_double_shift?: boolean
          first_shift_duration_minutes?: number
          id?: string
          legal_name?: string
          main_email?: string
          main_phone?: string
          main_whatsapp?: string
          morning_reminder_enabled?: boolean
          name?: string
          no_show_tolerance_minutes?: number
          notify_restaurant_on_confirmation?: boolean
          online_config?: NonNullable<Json>
          online_enabled?: boolean
          online_turns_override?: boolean
          privacy_email?: string
          public_address?: string
          public_logo_url?: string
          registered_address?: string
          reminder_default_channel?: string
          schedule_exceptions?: NonNullable<Json>
          settings?: NonNullable<Json>
          tempo_riassetto_minuti?: number
          timezone?: string
          vat_number?: string
          web_slug?: string | null
          website_url?: string
        }
        Relationships: []
      }
      rooms: {
        Row: {
          capacity: number | null
          closed_periods: NonNullable<Json>
          closed_shifts: string[]
          created_at: string
          double_shifts: NonNullable<Json>
          environment: string
          grid_cols: number
          grid_rows: number
          id: string
          is_outdoor: boolean
          locked: boolean
          name: string
          open_days: number[]
          restaurant_id: string | null
          sort_order: number
          walls: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          capacity?: number | null
          closed_periods?: NonNullable<Json>
          closed_shifts?: string[]
          created_at?: string
          double_shifts?: NonNullable<Json>
          environment?: string
          grid_cols?: number
          grid_rows?: number
          id?: string
          is_outdoor?: boolean
          locked?: boolean
          name: string
          open_days?: number[]
          restaurant_id?: string | null
          sort_order?: number
          walls?: NonNullable<Json>
        }
        Update: {
          capacity?: number | null
          closed_periods?: NonNullable<Json>
          closed_shifts?: string[]
          created_at?: string
          double_shifts?: NonNullable<Json>
          environment?: string
          grid_cols?: number
          grid_rows?: number
          id?: string
          is_outdoor?: boolean
          locked?: boolean
          name?: string
          open_days?: number[]
          restaurant_id?: string | null
          sort_order?: number
          walls?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "rooms_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      service_notes: {
        Row: {
          body: string
          date: string
          id: string
          restaurant_id: string
          shift: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          date: string
          id?: string
          restaurant_id?: string
          shift: string
          updated_at?: string
        }
        Update: {
          body?: string
          date?: string
          id?: string
          restaurant_id?: string
          shift?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_notes_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      service_notifications: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          id: string
          kind: string
          message: string
          read_at: string | null
          reservation_id: string | null
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          kind: string
          message: string
          read_at?: string | null
          reservation_id?: string | null
          restaurant_id: string
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          kind?: string
          message?: string
          read_at?: string | null
          reservation_id?: string | null
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_notifications_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_notifications_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_configure_delivery: { Args: { _rid: string }; Returns: boolean }
      can_use_restaurant: { Args: { _rid: string }; Returns: boolean }
      cancel_overdue_online_bookings: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      claim_daily_service_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      claim_morning_reminder: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      close_weather_service: {
        Args: {
          _date: string
          _expected: Json
          _plan: Json
          _rid: string
          _shift: string
        }
        Returns: Json
      }
      create_restaurant: {
        Args: { _display_name: string; _name: string }
        Returns: string
      }
      create_restaurant_from_backup: {
        Args: { _backup_data: Json; _name: string }
        Returns: string
      }
      create_service_walkin: {
        Args: { _name?: string; _people: number; _table: string }
        Returns: string
      }
      decide_customer_change: {
        Args: {
          _accept: boolean
          _expected: Json
          _extras?: Json
          _id: string
          _reason?: string
          _rid: string
          _tables?: string[]
        }
        Returns: Json
      }
      decide_online_booking: {
        Args: {
          _accept: boolean
          _extras?: Json
          _id: string
          _reason?: string
          _restaurant_id: string
          _tables?: string[]
        }
        Returns: Json
      }
      delete_own_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      delete_restaurant_cascade: {
        Args: { _restaurant_id: string }
        Returns: undefined
      }
      delete_restaurant_user: {
        Args: {
          _delete_from_auth?: boolean
          _restaurant_id: string
          _user_id: string
        }
        Returns: undefined
      }
      export_restaurant_data: {
        Args: { _restaurant_id: string; _sections?: string[] }
        Returns: Json
      }
      gantt_apply_changes: {
        Args: { _changes: Json; _override_locks?: boolean; _rid: string }
        Returns: undefined
      }
      get_invite: {
        Args: { _token: string }
        Returns: {
          email: string
          name: string
          restaurant_name: string
          role: string
        }[]
      }
      get_online_booking_page: { Args: { _slug: string }; Returns: Json }
      get_online_booking_slots: {
        Args: { _date: string; _shift: string; _slug: string }
        Returns: Json
      }
      get_restaurant_legal: { Args: { _slug: string }; Returns: Json }
      handle_unconfirmed_booking: {
        Args: { _action: string; _id: string; _rid: string }
        Returns: boolean
      }
      is_master: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_public_restaurants: {
        Args: Record<PropertyKey, never>
        Returns: {
          name: string
          slug: string
        }[]
      }
      live_reservation_event: {
        Args: { _action: string; _expected: Json; _id: string; _rid: string }
        Returns: undefined
      }
      live_transfer: {
        Args: {
          _expected_from?: string[]
          _expected_other?: string[]
          _from: string
          _other?: string
          _rid: string
          _source: string
          _to: string
        }
        Returns: undefined
      }
      live_walkin: {
        Args: {
          _limited?: boolean
          _name: string
          _people: number
          _table: string
        }
        Returns: string
      }
      manage_customer_booking:
        | {
            Args: {
              _action: string
              _people?: number
              _time?: string
              _token: string
            }
            Returns: Json
          }
        | {
            Args: {
              _action: string
              _date?: string
              _people?: number
              _shift?: string
              _time?: string
              _token: string
            }
            Returns: Json
          }
      manage_customer_booking_v2: {
        Args: {
          _action: string
          _date?: string
          _people?: number
          _shift?: string
          _time?: string
          _token: string
        }
        Returns: Json
      }
      manage_online_reservation: {
        Args: { _action?: string; _token: string }
        Returns: Json
      }
      my_restaurant_id: { Args: Record<PropertyKey, never>; Returns: string }
      online_booking_date_allowed: {
        Args: { _date: string; _rid: string }
        Returns: boolean
      }
      online_booking_duration: {
        Args: { _date: string; _rid: string; _shift: string; _time: string }
        Returns: number
      }
      online_day_remaining: {
        Args: { _date: string; _rid: string; _shift: string }
        Returns: number
      }
      online_effective_config: { Args: { _rid: string }; Returns: Json }
      online_effective_settings: { Args: { _rid: string }; Returns: Json }
      online_service_open: {
        Args: { _date: string; _rid: string; _shift: string }
        Returns: boolean
      }
      online_shift_remaining: {
        Args: { _date: string; _rid: string; _shift: string }
        Returns: number
      }
      online_slot_max_party: {
        Args: { _date: string; _rid: string; _shift: string; _time: string }
        Returns: number
      }
      online_slot_remaining: {
        Args: {
          _date: string
          _exclude?: string
          _rid: string
          _shift: string
          _time: string
        }
        Returns: number
      }
      online_slot_turn: {
        Args: { _date: string; _rid: string; _shift: string; _time: string }
        Returns: number
      }
      restaurant_backup_inventory: {
        Args: { _restaurant_id: string }
        Returns: Json
      }
      restaurant_web_double_day: {
        Args: { _date: string; _rid: string }
        Returns: boolean
      }
      restore_restaurant_data: {
        Args: { _backup_data: Json; _target_restaurant_id: string }
        Returns: boolean
      }
      restore_service_reservation: {
        Args: { _id: string; _without_tables?: boolean }
        Returns: boolean
      }
      room_service_open: {
        Args: {
          _date: string
          _room: Omit<
            Database["public"]["Tables"]["rooms"]["Row"],
            Database["public"]["Tables"]["rooms"]["ComputedFields"]
          >
          _shift: string
        }
        Returns: boolean
      }
      room_weather_closed: {
        Args: {
          _date: string
          _room: Omit<
            Database["public"]["Tables"]["rooms"]["Row"],
            Database["public"]["Tables"]["rooms"]["ComputedFields"]
          >
          _shift: string
        }
        Returns: boolean
      }
      schedule_exception_state: {
        Args: { _date: string; _rid: string; _shift: string }
        Returns: number
      }
      seat_walkin_freed: {
        Args: { _name?: string; _people: number; _table: string }
        Returns: string
      }
      seat_walkin_limited: {
        Args: { _name?: string; _people: number; _table: string }
        Returns: string
      }
      set_operator_name: { Args: { _name: string }; Returns: undefined }
      submit_online_booking: {
        Args: { _data: Json; _slug: string }
        Returns: Json
      }
      submit_online_booking_before_table_cap: {
        Args: { _data: Json; _slug: string }
        Returns: Json
      }
      submit_online_booking_original: {
        Args: { _data: Json; _slug: string }
        Returns: Json
      }
      update_operator_profile: {
        Args: {
          _name: string
          _notes: string
          _operational_role: string
          _phone: string
        }
        Returns: undefined
      }
      validate_online_assignment: {
        Args: { _extras: Json; _id: string; _rid: string; _tables: string[] }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
