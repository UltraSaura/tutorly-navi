Warning: truncated output (original token count: 26956)
Total output lines: 3609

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
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          admin_id: string
          context: string | null
          created_at: string
          details: Json | null
          id: string
          ip_address: unknown
          metadata: Json | null
          target_id: string | null
          target_table: string | null
        }
        Insert: {
          action: string
          admin_id: string
          context?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          ip_address?: unknown
          metadata?: Json | null
          target_id?: string | null
          target_table?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          context?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          ip_address?: unknown
          metadata?: Json | null
          target_id?: string | null
          target_table?: string | null
        }
        Relationships: []
      }
      ai_model_keys: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          key_value: string
          name: string
          provider_id: string
          updated_at: string
          vault_secret_name: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          key_value: string
          name: string
          provider_id: string
          updated_at?: string
          vault_secret_name?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          key_value?: string
          name?: string
          provider_id?: string
          updated_at?: string
          vault_secret_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_model_keys_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "ai_model_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_model_providers: {
        Row: {
          api_base_url: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          api_base_url: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          api_base_url?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_models: {
        Row: {
          capabilities: string[] | null
          context_window: number | null
          created_at: string
          id: string
          is_active: boolean
          max_tokens: number | null
          model_function: string | null
          model_id: string
          name: string
          pricing_input: number | null
          pricing_output: number | null
          provider_id: string
          updated_at: string
        }
        Insert: {
          capabilities?: string[] | null
          context_window?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          max_tokens?: number | null
          model_function?: string | null
          model_id: string
          name: string
          pricing_input?: number | null
          pricing_output?: number | null
          provider_id: string
          updated_at?: string
        }
        Update: {
          capabilities?: string[] | null
          context_window?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          max_tokens?: number | null
          model_function?: string | null
          model_id?: string
          name?: string
          pricing_input?: number | null
          pricing_output?: number | null
          provider_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_models_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "ai_model_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      app_feature_flags: {
        Row: {
          created_at: string
          description: string | null
          enabled: boolean
          key: string
          metadata: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          key: string
          metadata?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          key?: string
          metadata?: Json
          updated_at?: string
        }
        Relationships: []
      }
      children: {
        Row: {
          contact_email: string | null
          created_at: string | null
          curriculum: string | null
          curriculum_country_code: string | null
          curriculum_level_code: string | null
          grade: string | null
          id: string
          settings_json: Json | null
          status: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          contact_email?: string | null
          created_at?: string | null
          curriculum?: string | null
          curriculum_country_code?: string | null
          curriculum_level_code?: string | null
          grade?: string | null
          id?: string
          settings_json?: Json | null
          status?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          contact_email?: string | null
          created_at?: string | null
          curriculum?: string | null
          curriculum_country_code?: string | null
          curriculum_level_code?: string | null
          grade?: string | null
          id?: string
          settings_json?: Json | null
          status?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "children_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      class_student_links: {
        Row: {
          class_id: string
          enrolled_at: string
          id: string
          student_id: string
        }
        Insert: {
          class_id: string
          enrolled_at?: string
          id?: string
          student_id: string
        }
        Update: {
          class_id?: string
          enrolled_at?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_student_links_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_student_links_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          country_code: string | null
          created_at: string
          id: string
          level_code: string | null
          name: string
          school_year: string | null
          subject_id: string | null
          teacher_id: string
          updated_at: string
        }
        Insert: {
          country_code?: string | null
          created_at?: string
          id?: string
          level_code?: string | null
          name: string
          school_year?: string | null
          subject_id?: string | null
          teacher_id: string
          updated_at?: string
        }
        Update: {
          country_code?: string | null
          created_at?: string
          id?: string
          level_code?: string | null
          name?: string
          school_year?: string | null
          subject_id?: string | null
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "classes_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      countries: {
        Row: {
          code: string
          created_at: string | null
          id: string
          name: string
        }
        Insert: {
          code: string
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          code?: string
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      curriculum_applicability: {
        Row: {
          created_at: string
          edition_id: string
          id: string
          level: Database["public"]["Enums"]["class_level"]
          school_year: string
          status: Database["public"]["Enums"]["applicability_status"]
          subject: Database["public"]["Enums"]["subject_code"]
          track: string | null
          valid_from: string
          valid_until: string | null
        }
        Insert: {
          created_at?: string
          edition_id: string
          id?: string
          level: Database["public"]["Enums"]["class_level"]
          school_year: string
          status: Database["public"]["Enums"]["applicability_status"]
          subject: Database["public"]["Enums"]["subject_code"]
          track?: string | null
          valid_from: string
          valid_until?: string | null
        }
        Update: {
          created_at?: string
          edition_id?: string
          id?: string
          level?: Database["public"]["Enums"]["class_level"]
          school_year?: string
          status?: Database["public"]["Enums"]["applicability_status"]
          subject?: Database["public"]["Enums"]["subject_code"]
          track?: string | null
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "curriculum_applicability_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "curriculum_edition"
            referencedColumns: ["id"]
          },
        ]
      }
      curriculum_edition: {
        Row: {
          bo_reference: string
          bo_url: string | null
          content_hash: string | null
          created_at: string
          cycle: string
          id: string
          ingested_at: string | null
          published_at: string | null
          source_pdf_url: string | null
          status: Database["public"]["Enums"]["edition_status"]
          subject: Database["public"]["Enums"]["subject_code"]
          subject_id: string | null
        }
        Insert: {
          bo_reference: string
          bo_url?: string | null
          content_hash?: string | null
          created_at?: string
          cycle: string
          id?: string
          ingested_at?: string | null
          published_at?: string | null
          source_pdf_url?: string | null
          status?: Database["public"]["Enums"]["edition_status"]
          subject: Database["public"]["Enums"]["subject_code"]
          subject_id?: string | null
        }
        Update: {
          bo_reference?: string
          bo_url?: string | null
          content_hash?: string | null
          created_at?: string
          cycle?: string
          id?: string
          ingested_at?: string | null
          published_at?: string | null
          source_pdf_url?: string | null
          status?: Database["public"]["Enums"]["edition_status"]
          subject?: Database["public"]["Enums"]["subject_code"]
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "curriculum_edition_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      curriculum_task_attempts: {
        Row: {
          answer_data: Json | null
          child_id: string
          created_at: string | null
          id: string
          is_correct: boolean | null
          objective_id: string | null
          success_criterion_id: string | null
          task_id: string
          time_spent_seconds: number | null
        }
        Insert: {
          answer_data?: Json | null
          child_id: string
          created_at?: string | null
          id?: string
          is_correct?: boolean | null
          objective_id?: string | null
          success_criterion_id?: string | null
          task_id: string
          time_spent_seconds?: number | null
        }
        Update: {
          answer_data?: Json | null
          child_id?: string
          created_at?: string | null
          id?: string
          is_correct?: boolean | null
          objective_id?: string | null
          success_criterion_id?: string | null
          task_id?: string
          time_spent_seconds?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "curriculum_task_attempts_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "curriculum_task_attempts_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "curriculum_task_attempts_success_criterion_id_fkey"
            columns: ["success_criterion_id"]
            isOneToOne: false
            referencedRelation: "success_criteria"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "curriculum_task_attempts_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      delegation_tokens: {
        Row: {
          child_id: string
          created_at: string | null
          expires_at: string
          guardian_id: string
          id: string
          jti_hash: string
          scope: string | null
          used_at: string | null
        }
        Insert: {
          child_id: string
          created_at?: string | null
          expires_at: string
          guardian_id: string
          id?: string
          jti_hash: string
          scope?: string | null
          used_at?: string | null
        }
        Update: {
          child_id?: string
          created_at?: string | null
          expires_at?: string
          guardian_id?: string
          id?: string
          jti_hash?: string
          scope?: string | null
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delegation_tokens_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delegation_tokens_guardian_id_fkey"
            columns: ["guardian_id"]
            isOneToOne: false
            referencedRelation: "guardians"
            referencedColumns: ["id"]
          },
        ]
      }
      domains: {
        Row: {
          code: string | null
          domain: string
          edition_id: string | null
          id: string
          label: string | null
          subject_id: string | null
        }
        Insert: {
          code?: string | null
          domain: string
          edition_id?: string | null
          id?: string
          label?: string | null
          subject_id?: string | null
        }
        Update: {
          code?: string | null
          domain?: string
          edition_id?: string | null
          id?: string
          label?: string | null
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "domains_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "curriculum_edition"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "domains_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_assets: {
        Row: {
          alt: string | null
          created_at: string
          exercise_id: string
          id: string
          label: string
          page_number: number | null
          paper_id: string
          public_url: string | null
          sort_order: number
          storage_path: string
          type: string
          updated_at: string
        }
        Insert: {
          alt?: string | null
          created_at?: string
          exercise_id: string
          id: string
          label: string
          page_number?: number | null
          paper_id: string
          public_url?: string | null
          sort_order?: number
          storage_path: string
          type: string
          updated_at?: string
        }
        Update: {
          alt?: string | null
          created_at?: string
          exercise_id?: string
          id?: string
          label?: string
          page_number?: number | null
          paper_id?: string
          public_url?: string | null
          sort_order?: number
          storage_path?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_assets_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exam_exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_assets_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_exercise_program_links: {
        Row: {
          confidence: number
          created_at: string
          exercise_id: string
          exercise_import_id: string
          id: string
          program_entry_id: string
          program_entry_type: string
          rationale: string
          updated_at: string
        }
        Insert: {
          confidence: number
          created_at?: string
          exercise_id: string
          exercise_import_id: string
          id: string
          program_entry_id: string
          program_entry_type: string
          rationale?: string
          updated_at?: string
        }
        Update: {
          confidence?: num…16956 tokens truncated…string
          user_id: string
          video_id: string | null
        }
        Insert: {
          category_id?: string | null
          consecutive_correct?: number
          created_at?: string
          id?: string
          last_watched_position_seconds?: number
          mastery_score?: number
          progress_percentage?: number
          progress_type: string
          quiz_score?: number | null
          subject_id?: string | null
          time_spent_seconds?: number
          topic_id?: string | null
          updated_at?: string
          user_id: string
          video_id?: string | null
        }
        Update: {
          category_id?: string | null
          consecutive_correct?: number
          created_at?: string
          id?: string
          last_watched_position_seconds?: number
          mastery_score?: number
          progress_percentage?: number
          progress_type?: string
          quiz_score?: number | null
          subject_id?: string | null
          time_spent_seconds?: number
          topic_id?: string | null
          updated_at?: string
          user_id?: string
          video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_learning_progress_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "learning_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_learning_progress_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_learning_progress_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_learning_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_learning_progress_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      users: {
        Row: {
          approval_reviewed_at: string | null
          approval_reviewed_by: string | null
          approval_status: string
          contact_email: string | null
          country: string | null
          created_at: string
          curriculum_country_code: string | null
          curriculum_level_code: string | null
          email: string | null
          first_name: string | null
          id: string
          last_name: string | null
          level: string | null
          phone_number: string | null
          product_tour_completed_at: string | null
          style: string | null
          updated_at: string
          user_type: string
          username: string | null
          username_set_at: string | null
        }
        Insert: {
          approval_reviewed_at?: string | null
          approval_reviewed_by?: string | null
          approval_status?: string
          contact_email?: string | null
          country?: string | null
          created_at?: string
          curriculum_country_code?: string | null
          curriculum_level_code?: string | null
          email?: string | null
          first_name?: string | null
          id: string
          last_name?: string | null
          level?: string | null
          phone_number?: string | null
          product_tour_completed_at?: string | null
          style?: string | null
          updated_at?: string
          user_type: string
          username?: string | null
          username_set_at?: string | null
        }
        Update: {
          approval_reviewed_at?: string | null
          approval_reviewed_by?: string | null
          approval_status?: string
          contact_email?: string | null
          country?: string | null
          created_at?: string
          curriculum_country_code?: string | null
          curriculum_level_code?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          level?: string | null
          phone_number?: string | null
          product_tour_completed_at?: string | null
          style?: string | null
          updated_at?: string
          user_type?: string
          username?: string | null
          username_set_at?: string | null
        }
        Relationships: []
      }
      video_quizzes: {
        Row: {
          correct_answer_index: number
          created_at: string
          explanation: string
          id: string
          language: string | null
          options: string[]
          order_index: number
          question: string
          question_latex: string | null
          timestamp_seconds: number
          updated_at: string
          video_id: string
          xp_reward: number
        }
        Insert: {
          correct_answer_index: number
          created_at?: string
          explanation: string
          id?: string
          language?: string | null
          options: string[]
          order_index?: number
          question: string
          question_latex?: string | null
          timestamp_seconds?: number
          updated_at?: string
          video_id: string
          xp_reward?: number
        }
        Update: {
          correct_answer_index?: number
          created_at?: string
          explanation?: string
          id?: string
          language?: string | null
          options?: string[]
          order_index?: number
          question?: string
          question_latex?: string | null
          timestamp_seconds?: number
          updated_at?: string
          video_id?: string
          xp_reward?: number
        }
        Relationships: [
          {
            foreignKeyName: "video_quizzes_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      videos: {
        Row: {
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          is_active: boolean
          language: string | null
          max_age: number | null
          min_age: number | null
          order_index: number
          school_levels: string[] | null
          subject_id: string | null
          subject_id_uuid: string | null
          tags: string[] | null
          thumbnail_url: string | null
          title: string
          topic_id: string
          transcript: string | null
          updated_at: string
          variant_group_id: string | null
          video_url: string
          xp_reward: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          language?: string | null
          max_age?: number | null
          min_age?: number | null
          order_index?: number
          school_levels?: string[] | null
          subject_id?: string | null
          subject_id_uuid?: string | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title: string
          topic_id: string
          transcript?: string | null
          updated_at?: string
          variant_group_id?: string | null
          video_url: string
          xp_reward?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          language?: string | null
          max_age?: number | null
          min_age?: number | null
          order_index?: number
          school_levels?: string[] | null
          subject_id?: string | null
          subject_id_uuid?: string | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title?: string
          topic_id?: string
          transcript?: string | null
          updated_at?: string
          variant_group_id?: string | null
          video_url?: string
          xp_reward?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_videos_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_videos_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "videos_subject_id_uuid_fkey"
            columns: ["subject_id_uuid"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      configured_models: {
        Row: {
          default_model_id: string | null
          fallback_primary_model_id: string | null
          fallback_secondary_model_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_list_teacher_access: {
        Args: Record<PropertyKey, never>
        Returns: {
          user_id: string
          email: string | null
          first_name: string | null
          last_name: string | null
          user_type: string | null
          approval_status: string | null
          teacher_enabled: boolean
          class_count: number
        }[]
      }
      admin_set_teacher_access: {
        Args: { _enabled: boolean; _target_user: string }
        Returns: undefined
      }
      admin_list_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          user_id: string
          email: string | null
          first_name: string | null
          last_name: string | null
          roles: string[]
        }[]
      }
      admin_set_role: {
        Args: { _role?: string | null; _target_user: string }
        Returns: undefined
      }
      create_vault_secret: {
        Args: { secret_name: string; secret_value: string }
        Returns: undefined
      }
      current_school_year: { Args: { ref_date?: string }; Returns: string }
      family_bootstrap: { Args: never; Returns: Json }
      family_current_learner: { Args: never; Returns: string }
      family_current_profile: { Args: never; Returns: Json }
      family_lock: { Args: never; Returns: undefined }
      family_parent_authorized: { Args: never; Returns: boolean }
      family_pin_reauth_attempt: {
        Args: { account: string; sid: string }
        Returns: boolean
      }
      family_profiles: { Args: never; Returns: Json }
      family_select_child: { Args: { child: string }; Returns: Json }
      family_set_pin: {
        Args: { account: string; new_pin: string; sid: string }
        Returns: undefined
      }
      family_unlock_parent: { Args: { pin: string }; Returns: Json }
      get_model_with_fallback: {
        Args: never
        Returns: {
          default_model_id: string
          fallback_primary_model_id: string
          fallback_secondary_model_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_admin_permission: {
        Args: { _capability: string; _user_id: string }
        Returns: boolean
      }
      is_super_admin: {
        Args: { _user_id: string }
        Returns: boolean
      }
      is_guardian_of_child: {
        Args: { _child_user_id: string; _guardian_user_id: string }
        Returns: boolean
      }
      publish_topic_lesson_version: {
        Args: { p_confirm?: boolean; p_topic_id: string; p_version_id: string }
        Returns: {
          created_at: string
          created_by: string
          id: string
          lesson_content: Json
          published_at: string | null
          published_by: string | null
          status: string
          topic_id: string
          updated_at: string
          validated_at: string | null
          validated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "topic_lesson_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      resolve_edition: {
        Args: {
          p_date?: string
          p_level: Database["public"]["Enums"]["class_level"]
          p_subject: Database["public"]["Enums"]["subject_code"]
          p_track?: string
        }
        Returns: string
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "moderator"
        | "student"
        | "parent"
        | "guardian"
        | "teacher"
        | "tester"
        | "content_manager"
        | "curriculum_manager"
        | "super_admin"
      applicability_status: "en_vigueur" | "transitoire" | "planifie"
      class_level:
        | "CP"
        | "CE1"
        | "CE2"
        | "CM1"
        | "CM2"
        | "6e"
        | "5e"
        | "4e"
        | "3e"
        | "2nde"
        | "1re"
        | "terminale"
      content_source: "official" | "generated"
      edition_status: "projet" | "active" | "superseded"
      subject_code:
        | "francais"
        | "mathematiques"
        | "histoire"
        | "geographie"
        | "sciences"
        | "emc"
        | "arts_plastiques"
        | "education_musicale"
        | "eps"
        | "langues_vivantes"
        | "technologie"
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
      app_role: [
        "admin",
        "moderator",
        "student",
        "parent",
        "guardian",
        "teacher",
        "tester",
        "content_manager",
        "curriculum_manager",
        "super_admin",
      ],
      applicability_status: ["en_vigueur", "transitoire", "planifie"],
      class_level: [
        "CP",
        "CE1",
        "CE2",
        "CM1",
        "CM2",
        "6e",
        "5e",
        "4e",
        "3e",
        "2nde",
        "1re",
        "terminale",
      ],
      content_source: ["official", "generated"],
      edition_status: ["projet", "active", "superseded"],
      subject_code: [
        "francais",
        "mathematiques",
        "histoire",
        "geographie",
        "sciences",
        "emc",
        "arts_plastiques",
        "education_musicale",
        "eps",
        "langues_vivantes",
        "technologie",
      ],
    },
  },
} as const
