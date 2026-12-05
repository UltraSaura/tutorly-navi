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
        ComputedFields: never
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
      admin_permissions: {
        Row: {
          capability: string
          created_at: string
          description: string
        }
        ComputedFields: never
        Insert: {
          capability: string
          created_at?: string
          description: string
        }
        Update: {
          capability?: string
          created_at?: string
          description?: string
        }
        Relationships: []
      }
      admin_role_permissions: {
        Row: {
          capability: string
          created_at: string
          role_name: string
        }
        ComputedFields: never
        Insert: {
          capability: string
          created_at?: string
          role_name: string
        }
        Update: {
          capability?: string
          created_at?: string
          role_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_role_permissions_capability_fkey"
            columns: ["capability"]
            isOneToOne: false
            referencedRelation: "admin_permissions"
            referencedColumns: ["capability"]
          },
        ]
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
          metadata: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          key: string
          metadata?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          key?: string
          metadata?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
          confidence?: number
          created_at?: string
          exercise_id?: string
          exercise_import_id?: string
          id?: string
          program_entry_id?: string
          program_entry_type?: string
          rationale?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_exercise_program_links_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exam_exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_exercises: {
        Row: {
          created_at: string
          discipline: string
          exam: string
          exercise_number: number | null
          fetched_at: string
          id: string
          import_id: string
          location: string
          paper_id: string
          parsed_content: Json | null
          parsing_confidence: string | null
          parsing_status: string
          pdf_hash: string
          pdf_url: string
          raw_text: string
          series: string | null
          session_year: number
          source_name: string
          source_url: string
          title: string | null
          updated_at: string
          variant: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discipline: string
          exam: string
          exercise_number?: number | null
          fetched_at: string
          id: string
          import_id: string
          location: string
          paper_id: string
          parsed_content?: Json | null
          parsing_confidence?: string | null
          parsing_status: string
          pdf_hash: string
          pdf_url: string
          raw_text?: string
          series?: string | null
          session_year: number
          source_name: string
          source_url: string
          title?: string | null
          updated_at?: string
          variant: string
        }
        Update: {
          created_at?: string
          discipline?: string
          exam?: string
          exercise_number?: number | null
          fetched_at?: string
          id?: string
          import_id?: string
          location?: string
          paper_id?: string
          parsed_content?: Json | null
          parsing_confidence?: string | null
          parsing_status?: string
          pdf_hash?: string
          pdf_url?: string
          raw_text?: string
          series?: string | null
          session_year?: number
          source_name?: string
          source_url?: string
          title?: string | null
          updated_at?: string
          variant?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_exercises_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_papers: {
        Row: {
          created_at: string
          discipline: string
          exam: string
          exercise_ids: NonNullable<Json>
          fetched_at: string
          id: string
          import_id: string
          level: string | null
          location: string
          parsing_status: string
          pdf_hash: string
          pdf_url: string
          raw_text: string
          series: string | null
          session_year: number
          source_id: string | null
          source_name: string
          source_url: string
          title: string | null
          updated_at: string
          variant: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discipline: string
          exam: string
          exercise_ids?: NonNullable<Json>
          fetched_at: string
          id: string
          import_id: string
          level?: string | null
          location: string
          parsing_status: string
          pdf_hash: string
          pdf_url: string
          raw_text?: string
          series?: string | null
          session_year: number
          source_id?: string | null
          source_name: string
          source_url: string
          title?: string | null
          updated_at?: string
          variant: string
        }
        Update: {
          created_at?: string
          discipline?: string
          exam?: string
          exercise_ids?: NonNullable<Json>
          fetched_at?: string
          id?: string
          import_id?: string
          level?: string | null
          location?: string
          parsing_status?: string
          pdf_hash?: string
          pdf_url?: string
          raw_text?: string
          series?: string | null
          session_year?: number
          source_id?: string | null
          source_name?: string
          source_url?: string
          title?: string | null
          updated_at?: string
          variant?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_papers_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "exam_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_question_corrections: {
        Row: {
          correct_answer: string | null
          created_at: string
          exam_paper_id: string | null
          exercise_id: string | null
          explanation_steps: NonNullable<Json>
          id: string
          question_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          correct_answer?: string | null
          created_at?: string
          exam_paper_id?: string | null
          exercise_id?: string | null
          explanation_steps?: NonNullable<Json>
          id?: string
          question_id: string
          source?: string
        }
        Update: {
          correct_answer?: string | null
          created_at?: string
          exam_paper_id?: string | null
          exercise_id?: string | null
          explanation_steps?: NonNullable<Json>
          id?: string
          question_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_question_corrections_exam_paper_id_fkey"
            columns: ["exam_paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_question_corrections_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exam_exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_sources: {
        Row: {
          created_at: string
          fetched_at: string
          id: string
          source_name: string
          source_url: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fetched_at: string
          id: string
          source_name: string
          source_url: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          fetched_at?: string
          id?: string
          source_name?: string
          source_url?: string
          updated_at?: string
        }
        Relationships: []
      }
      exam_training_items: {
        Row: {
          choices: Json | null
          context: string | null
          created_at: string
          curriculum_objective_ids: string[] | null
          difficulty: string
          documents: NonNullable<Json>
          exam: string
          exam_style: string | null
          expected_answer: Json | null
          hints: Json | null
          id: string
          item_type: string
          level: string
          metadata: NonNullable<Json>
          paper_id: string | null
          prompt: string
          questions: NonNullable<Json>
          skill: string | null
          skill_tags: string[]
          solution: string | null
          source_exercise_id: string | null
          source_label: string | null
          source_year: number | null
          status: string
          subject_slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          choices?: Json | null
          context?: string | null
          created_at?: string
          curriculum_objective_ids?: string[] | null
          difficulty?: string
          documents?: NonNullable<Json>
          exam: string
          exam_style?: string | null
          expected_answer?: Json | null
          hints?: Json | null
          id: string
          item_type: string
          level: string
          metadata?: NonNullable<Json>
          paper_id?: string | null
          prompt: string
          questions?: NonNullable<Json>
          skill?: string | null
          skill_tags?: string[]
          solution?: string | null
          source_exercise_id?: string | null
          source_label?: string | null
          source_year?: number | null
          status?: string
          subject_slug: string
          updated_at?: string
        }
        Update: {
          choices?: Json | null
          context?: string | null
          created_at?: string
          curriculum_objective_ids?: string[] | null
          difficulty?: string
          documents?: NonNullable<Json>
          exam?: string
          exam_style?: string | null
          expected_answer?: Json | null
          hints?: Json | null
          id?: string
          item_type?: string
          level?: string
          metadata?: NonNullable<Json>
          paper_id?: string | null
          prompt?: string
          questions?: NonNullable<Json>
          skill?: string | null
          skill_tags?: string[]
          solution?: string | null
          source_exercise_id?: string | null
          source_label?: string | null
          source_year?: number | null
          status?: string
          subject_slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_training_items_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_training_items_source_exercise_id_fkey"
            columns: ["source_exercise_id"]
            isOneToOne: false
            referencedRelation: "exam_exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_attempts: {
        Row: {
          attempt_number: number
          created_at: string
          exercise_history_id: string
          explanation_id: string | null
          id: string
          is_correct: boolean | null
          time_spent_seconds: number | null
          user_answer: string
        }
        ComputedFields: never
        Insert: {
          attempt_number: number
          created_at?: string
          exercise_history_id: string
          explanation_id?: string | null
          id?: string
          is_correct?: boolean | null
          time_spent_seconds?: number | null
          user_answer: string
        }
        Update: {
          attempt_number?: number
          created_at?: string
          exercise_history_id?: string
          explanation_id?: string | null
          id?: string
          is_correct?: boolean | null
          time_spent_seconds?: number | null
          user_answer?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_attempts_exercise_history_id_fkey"
            columns: ["exercise_history_id"]
            isOneToOne: false
            referencedRelation: "exercise_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_attempts_explanation_id_fkey"
            columns: ["explanation_id"]
            isOneToOne: false
            referencedRelation: "exercise_explanations_cache"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_explanations_cache: {
        Row: {
          correct_answer: string | null
          created_at: string
          exercise_content: string
          exercise_hash: string
          explanation_data: NonNullable<Json>
          explanation_image_url: string | null
          id: string
          quality_score: number | null
          subject_id: string | null
          updated_at: string
          usage_count: number | null
        }
        ComputedFields: never
        Insert: {
          correct_answer?: string | null
          created_at?: string
          exercise_content: string
          exercise_hash: string
          explanation_data: NonNullable<Json>
          explanation_image_url?: string | null
          id?: string
          quality_score?: number | null
          subject_id?: string | null
          updated_at?: string
          usage_count?: number | null
        }
        Update: {
          correct_answer?: string | null
          created_at?: string
          exercise_content?: string
          exercise_hash?: string
          explanation_data?: NonNullable<Json>
          explanation_image_url?: string | null
          id?: string
          quality_score?: number | null
          subject_id?: string | null
          updated_at?: string
          usage_count?: number | null
        }
        Relationships: []
      }
      exercise_history: {
        Row: {
          attempts_count: number | null
          created_at: string
          exercise_content: string
          explanation_generated_at: string | null
          id: string
          is_correct: boolean | null
          show_correct_answer_to_child: boolean | null
          subject_id: string | null
          time_spent_seconds: number | null
          topic_id: string | null
          updated_at: string
          user_answer: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts_count?: number | null
          created_at?: string
          exercise_content: string
          explanation_generated_at?: string | null
          id?: string
          is_correct?: boolean | null
          show_correct_answer_to_child?: boolean | null
          subject_id?: string | null
          time_spent_seconds?: number | null
          topic_id?: string | null
          updated_at?: string
          user_answer?: string | null
          user_id: string
        }
        Update: {
          attempts_count?: number | null
          created_at?: string
          exercise_content?: string
          explanation_generated_at?: string | null
          id?: string
          is_correct?: boolean | null
          show_correct_answer_to_child?: boolean | null
          subject_id?: string | null
          time_spent_seconds?: number | null
          topic_id?: string | null
          updated_at?: string
          user_answer?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_history_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      explanations_cache: {
        Row: {
          attempt_id: string
          correct_answer: string
          generated_at: string | null
          id: string
          steps_json: NonNullable<Json>
          tips_for_parent: string | null
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          correct_answer: string
          generated_at?: string | null
          id?: string
          steps_json: NonNullable<Json>
          tips_for_parent?: string | null
        }
        Update: {
          attempt_id?: string
          correct_answer?: string
          generated_at?: string | null
          id?: string
          steps_json?: NonNullable<Json>
          tips_for_parent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "explanations_cache_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "exercise_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      guardian_child_links: {
        Row: {
          child_id: string
          created_at: string | null
          guardian_id: string
          id: string
          permissions_json: Json | null
          relation: string | null
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string | null
          guardian_id: string
          id?: string
          permissions_json?: Json | null
          relation?: string | null
        }
        Update: {
          child_id?: string
          created_at?: string | null
          guardian_id?: string
          id?: string
          permissions_json?: Json | null
          relation?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guardian_child_links_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guardian_child_links_guardian_id_fkey"
            columns: ["guardian_id"]
            isOneToOne: false
            referencedRelation: "guardians"
            referencedColumns: ["id"]
          },
        ]
      }
      guardians: {
        Row: {
          address_json: Json | null
          billing_customer_id: string | null
          created_at: string | null
          id: string
          phone: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address_json?: Json | null
          billing_customer_id?: string | null
          created_at?: string | null
          id?: string
          phone?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          address_json?: Json | null
          billing_customer_id?: string | null
          created_at?: string | null
          id?: string
          phone?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guardians_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      hermes_jobs: {
        Row: {
          created_at: string
          edition_id: string
          error: string | null
          finished_at: string | null
          id: string
          started_at: string | null
          stats: Json | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edition_id: string
          error?: string | null
          finished_at?: string | null
          id?: string
          started_at?: string | null
          stats?: Json | null
          status?: string
        }
        Update: {
          created_at?: string
          edition_id?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          started_at?: string | null
          stats?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "hermes_jobs_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "curriculum_edition"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_explanations_cache: {
        Row: {
          correct_answer: string | null
          created_at: string
          exercise_content: string
          exercise_hash: string
          explanation_data: NonNullable<Json>
          explanation_image_url: string | null
          id: string
          learner_user_id: string
          quality_score: number | null
          subject_id: string | null
          updated_at: string
          usage_count: number | null
        }
        ComputedFields: never
        Insert: {
          correct_answer?: string | null
          created_at?: string
          exercise_content: string
          exercise_hash: string
          explanation_data: NonNullable<Json>
          explanation_image_url?: string | null
          id?: string
          learner_user_id?: string
          quality_score?: number | null
          subject_id?: string | null
          updated_at?: string
          usage_count?: number | null
        }
        Update: {
          correct_answer?: string | null
          created_at?: string
          exercise_content?: string
          exercise_hash?: string
          explanation_data?: NonNullable<Json>
          explanation_image_url?: string | null
          id?: string
          learner_user_id?: string
          quality_score?: number | null
          subject_id?: string | null
          updated_at?: string
          usage_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "learner_explanations_cache_learner_user_id_fkey"
            columns: ["learner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_categories: {
        Row: {
          created_at: string
          description: string | null
          icon_name: string
          id: string
          is_active: boolean
          name: string
          order_index: number
          slug: string
          subject_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          icon_name: string
          id?: string
          is_active?: boolean
          name: string
          order_index?: number
          slug: string
          subject_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          icon_name?: string
          id?: string
          is_active?: boolean
          name?: string
          order_index?: number
          slug?: string
          subject_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_categories_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_interaction_events: {
        Row: {
          activity_id: string | null
          block_id: string | null
          created_at: string
          event_id: string
          event_kind: string
          evidence_class: string
          lesson_version_id: string | null
          level_id: string | null
          metadata: NonNullable<Json>
          objective_id: string | null
          occurred_at: string
          sequence_number: number
          session_id: string
          student_id: string
          topic_id: string | null
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          block_id?: string | null
          created_at?: string
          event_id: string
          event_kind: string
          evidence_class: string
          lesson_version_id?: string | null
          level_id?: string | null
          metadata?: NonNullable<Json>
          objective_id?: string | null
          occurred_at?: string
          sequence_number: number
          session_id: string
          student_id: string
          topic_id?: string | null
        }
        Update: {
          activity_id?: string | null
          block_id?: string | null
          created_at?: string
          event_id?: string
          event_kind?: string
          evidence_class?: string
          lesson_version_id?: string | null
          level_id?: string | null
          metadata?: NonNullable<Json>
          objective_id?: string | null
          occurred_at?: string
          sequence_number?: number
          session_id?: string
          student_id?: string
          topic_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_interaction_events_lesson_version_id_fkey"
            columns: ["lesson_version_id"]
            isOneToOne: false
            referencedRelation: "topic_lesson_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_interaction_events_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_interaction_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_interaction_events_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_sessions: {
        Row: {
          child_id: string
          completed_at: string | null
          completion_percentage: number | null
          created_at: string | null
          duration_minutes: number | null
          id: string
          lesson_id: string | null
          lesson_id_uuid: string | null
          notes: string | null
          objective_ids: Json | null
          started_at: string | null
          success_criterion_ids: Json | null
        }
        ComputedFields: never
        Insert: {
          child_id: string
          completed_at?: string | null
          completion_percentage?: number | null
          created_at?: string | null
          duration_minutes?: number | null
          id?: string
          lesson_id?: string | null
          lesson_id_uuid?: string | null
          notes?: string | null
          objective_ids?: Json | null
          started_at?: string | null
          success_criterion_ids?: Json | null
        }
        Update: {
          child_id?: string
          completed_at?: string | null
          completion_percentage?: number | null
          created_at?: string | null
          duration_minutes?: number | null
          id?: string
          lesson_id?: string | null
          lesson_id_uuid?: string | null
          notes?: string | null
          objective_ids?: Json | null
          started_at?: string | null
          success_criterion_ids?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "lesson_sessions_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_sessions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_sessions_lesson_id_uuid_fkey"
            columns: ["lesson_id_uuid"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id_new"]
          },
        ]
      }
      lessons: {
        Row: {
          bo_reference: string | null
          created_at: string
          edition_id: string | null
          id: string
          id_new: string
          materials: string | null
          misconceptions: string | null
          objective_ids: NonNullable<Json>
          student_worksheet: string | null
          success_criterion_ids: NonNullable<Json>
          teacher_talk: string | null
          title: string
          topic_id: string | null
          unit_id: string | null
        }
        ComputedFields: never
        Insert: {
          bo_reference?: string | null
          created_at?: string
          edition_id?: string | null
          id: string
          id_new?: string
          materials?: string | null
          misconceptions?: string | null
          objective_ids?: NonNullable<Json>
          student_worksheet?: string | null
          success_criterion_ids?: NonNullable<Json>
          teacher_talk?: string | null
          title: string
          topic_id?: string | null
          unit_id?: string | null
        }
        Update: {
          bo_reference?: string | null
          created_at?: string
          edition_id?: string | null
          id?: string
          id_new?: string
          materials?: string | null
          misconceptions?: string | null
          objective_ids?: NonNullable<Json>
          student_worksheet?: string | null
          success_criterion_ids?: NonNullable<Json>
          teacher_talk?: string | null
          title?: string
          topic_id?: string | null
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "curriculum_edition"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      objective_mastery: {
        Row: {
          attempts_count: number
          country_code: string | null
          created_at: string
          id: string
          last_attempt_at: string | null
          level_code: string | null
          objective_id: string
          objective_id_uuid: string | null
          score_percent: number
          status: string
          student_id: string
          topic_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts_count?: number
          country_code?: string | null
          created_at?: string
          id?: string
          last_attempt_at?: string | null
          level_code?: string | null
          objective_id: string
          objective_id_uuid?: string | null
          score_percent?: number
          status?: string
          student_id: string
          topic_id: string
          updated_at?: string
        }
        Update: {
          attempts_count?: number
          country_code?: string | null
          created_at?: string
          id?: string
          last_attempt_at?: string | null
          level_code?: string | null
          objective_id?: string
          objective_id_uuid?: string | null
          score_percent?: number
          status?: string
          student_id?: string
          topic_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "objective_mastery_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objective_mastery_objective_id_uuid_fkey"
            columns: ["objective_id_uuid"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id_new"]
          },
          {
            foreignKeyName: "objective_mastery_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objective_mastery_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      objectives: {
        Row: {
          created_at: string
          domain: string | null
          domain_id: string | null
          domain_id_uuid: string | null
          id: string
          id_new: string
          keywords: string[] | null
          level: string
          notes_from_prog: string | null
          skill_id: string | null
          subdomain: string
          subdomain_id: string | null
          subdomain_id_uuid: string | null
          subject_id: string | null
          subject_id_uuid: string | null
          text: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain?: string | null
          domain_id?: string | null
          domain_id_uuid?: string | null
          id: string
          id_new?: string
          keywords?: string[] | null
          level: string
          notes_from_prog?: string | null
          skill_id?: string | null
          subdomain: string
          subdomain_id?: string | null
          subdomain_id_uuid?: string | null
          subject_id?: string | null
          subject_id_uuid?: string | null
          text: string
        }
        Update: {
          created_at?: string
          domain?: string | null
          domain_id?: string | null
          domain_id_uuid?: string | null
          id?: string
          id_new?: string
          keywords?: string[] | null
          level?: string
          notes_from_prog?: string | null
          skill_id?: string | null
          subdomain?: string
          subdomain_id?: string | null
          subdomain_id_uuid?: string | null
          subject_id?: string | null
          subject_id_uuid?: string | null
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "objectives_domain_fkey"
            columns: ["domain"]
            isOneToOne: false
            referencedRelation: "domains"
            referencedColumns: ["domain"]
          },
          {
            foreignKeyName: "objectives_domain_id_uuid_fkey"
            columns: ["domain_id_uuid"]
            isOneToOne: false
            referencedRelation: "domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objectives_subdomain_id_uuid_fkey"
            columns: ["subdomain_id_uuid"]
            isOneToOne: false
            referencedRelation: "subdomains"
            referencedColumns: ["id_new"]
          },
          {
            foreignKeyName: "objectives_subject_id_uuid_fkey"
            columns: ["subject_id_uuid"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_child: {
        Row: {
          child_id: string
          created_at: string
          id: string
          parent_id: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          id?: string
          parent_id: string
        }
        Update: {
          child_id?: string
          created_at?: string
          id?: string
          parent_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_child_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_child_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pedagogical_example_generation_claims: {
        Row: {
          claim_key: string
          claimed_at: string
          expires_at: string
        }
        ComputedFields: never
        Insert: {
          claim_key: string
          claimed_at?: string
          expires_at: string
        }
        Update: {
          claim_key?: string
          claimed_at?: string
          expires_at?: string
        }
        Relationships: []
      }
      pedagogical_example_library: {
        Row: {
          artifact: NonNullable<Json>
          artifact_kind: string
          artifact_schema_version: string
          country_code: string
          created_at: string
          curriculum_key: string
          curriculum_version: string
          difficulty_band: string
          example_signature: string
          exercise_family: string
          grade_level: string
          id: string
          language: string
          learning_objective: string
          learning_objective_id: string
          mathematical_convention: string
          pedagogical_approved_at: string | null
          pedagogical_approved_by: string | null
          quality_score: number
          teaching_method: string
          updated_at: string
          usage_count: number
          validation_status: string
        }
        ComputedFields: never
        Insert: {
          artifact: NonNullable<Json>
          artifact_kind?: string
          artifact_schema_version?: string
          country_code: string
          created_at?: string
          curriculum_key: string
          curriculum_version?: string
          difficulty_band: string
          example_signature: string
          exercise_family: string
          grade_level: string
          id?: string
          language: string
          learning_objective?: string
          learning_objective_id?: string
          mathematical_convention?: string
          pedagogical_approved_at?: string | null
          pedagogical_approved_by?: string | null
          quality_score?: number
          teaching_method: string
          updated_at?: string
          usage_count?: number
          validation_status?: string
        }
        Update: {
          artifact?: NonNullable<Json>
          artifact_kind?: string
          artifact_schema_version?: string
          country_code?: string
          created_at?: string
          curriculum_key?: string
          curriculum_version?: string
          difficulty_band?: string
          example_signature?: string
          exercise_family?: string
          grade_level?: string
          id?: string
          language?: string
          learning_objective?: string
          learning_objective_id?: string
          mathematical_convention?: string
          pedagogical_approved_at?: string | null
          pedagogical_approved_by?: string | null
          quality_score?: number
          teaching_method?: string
          updated_at?: string
          usage_count?: number
          validation_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedagogical_example_library_pedagogical_approved_by_fkey"
            columns: ["pedagogical_approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      prompt_templates: {
        Row: {
          auto_activate: boolean | null
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          priority: number | null
          prompt_content: string
          subject: string | null
          tags: string[] | null
          updated_at: string | null
          usage_type: string
        }
        ComputedFields: never
        Insert: {
          auto_activate?: boolean | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          priority?: number | null
          prompt_content: string
          subject?: string | null
          tags?: string[] | null
          updated_at?: string | null
          usage_type: string
        }
        Update: {
          auto_activate?: boolean | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          priority?: number | null
          prompt_content?: string
          subject?: string | null
          tags?: string[] | null
          updated_at?: string | null
          usage_type?: string
        }
        Relationships: []
      }
      quiz_bank_assignments: {
        Row: {
          bank_id: string
          created_at: string
          display_context: string
          id: string
          is_active: boolean | null
          min_completed_in_set: number | null
          topic_id: string | null
          trigger_after_n_videos: number | null
          trigger_video_id: string | null
          updated_at: string
          video_ids: string[] | null
        }
        ComputedFields: never
        Insert: {
          bank_id: string
          created_at?: string
          display_context?: string
          id?: string
          is_active?: boolean | null
          min_completed_in_set?: number | null
          topic_id?: string | null
          trigger_after_n_videos?: number | null
          trigger_video_id?: string | null
          updated_at?: string
          video_ids?: string[] | null
        }
        Update: {
          bank_id?: string
          created_at?: string
          display_context?: string
          id?: string
          is_active?: boolean | null
          min_completed_in_set?: number | null
          topic_id?: string | null
          trigger_after_n_videos?: number | null
          trigger_video_id?: string | null
          updated_at?: string
          video_ids?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_bank_assignments_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "quiz_banks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_bank_assignments_trigger_video_id_fkey"
            columns: ["trigger_video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_bank_attempts: {
        Row: {
          bank_id: string
          created_at: string
          details: Json | null
          id: string
          max_score: number
          score: number
          took_seconds: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bank_id: string
          created_at?: string
          details?: Json | null
          id?: string
          max_score: number
          score: number
          took_seconds?: number | null
          user_id: string
        }
        Update: {
          bank_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          max_score?: number
          score?: number
          took_seconds?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_bank_attempts_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "quiz_banks"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_bank_questions: {
        Row: {
          bank_id: string
          created_at: string
          difficulty: number
          id: string
          payload: NonNullable<Json>
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bank_id: string
          created_at?: string
          difficulty?: number
          id: string
          payload: NonNullable<Json>
          position?: number
          updated_at?: string
        }
        Update: {
          bank_id?: string
          created_at?: string
          difficulty?: number
          id?: string
          payload?: NonNullable<Json>
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_bank_questions_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "quiz_banks"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_bank_variants: {
        Row: {
          bank_id: string
          created_at: string
          description: string | null
          id: string
          language: string
          questions: NonNullable<Json>
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bank_id: string
          created_at?: string
          description?: string | null
          id?: string
          language: string
          questions?: NonNullable<Json>
          title: string
          updated_at?: string
        }
        Update: {
          bank_id?: string
          created_at?: string
          description?: string | null
          id?: string
          language?: string
          questions?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_bank_variants_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "quiz_banks"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_banks: {
        Row: {
          created_at: string
          description: string | null
          id: string
          primary_topic_id: string | null
          school_levels: string[] | null
          shuffle: boolean | null
          source_language: string | null
          source_text_snapshot: string | null
          source_topic_ids: string[] | null
          source_type: string | null
          source_video_ids: string[] | null
          subject_id: string | null
          time_limit_sec: number | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id: string
          primary_topic_id?: string | null
          school_levels?: string[] | null
          shuffle?: boolean | null
          source_language?: string | null
          source_text_snapshot?: string | null
          source_topic_ids?: string[] | null
          source_type?: string | null
          source_video_ids?: string[] | null
          subject_id?: string | null
          time_limit_sec?: number | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          primary_topic_id?: string | null
          school_levels?: string[] | null
          shuffle?: boolean | null
          source_language?: string | null
          source_text_snapshot?: string | null
          source_topic_ids?: string[] | null
          source_type?: string | null
          source_video_ids?: string[] | null
          subject_id?: string | null
          time_limit_sec?: number | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_banks_primary_topic_id_fkey"
            columns: ["primary_topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_banks_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      school_levels: {
        Row: {
          country_code: string
          created_at: string | null
          id: string
          level_code: string
          level_name: string
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          country_code: string
          created_at?: string | null
          id?: string
          level_code: string
          level_name: string
          sort_order?: number | null
        }
        Update: {
          country_code?: string
          created_at?: string | null
          id?: string
          level_code?: string
          level_name?: string
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "school_levels_country_code_fkey"
            columns: ["country_code"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["code"]
          },
        ]
      }
      sidebar_tabs: {
        Row: {
          created_at: string | null
          icon_name: string
          id: string
          is_visible: boolean | null
          path: string
          sort_order: number | null
          title: string
          updated_at: string | null
          user_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          icon_name: string
          id?: string
          is_visible?: boolean | null
          path: string
          sort_order?: number | null
          title: string
          updated_at?: string | null
          user_type?: string
        }
        Update: {
          created_at?: string | null
          icon_name?: string
          id?: string
          is_visible?: boolean | null
          path?: string
          sort_order?: number | null
          title?: string
          updated_at?: string | null
          user_type?: string
        }
        Relationships: []
      }
      spaced_review_states: {
        Row: {
          concept_id: string
          created_at: string
          id: string
          last_result_correct: boolean | null
          last_reviewed_at: string | null
          next_review_at: string
          objective_id: string | null
          stage: number
          student_id: string
          subject_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          concept_id: string
          created_at?: string
          id?: string
          last_result_correct?: boolean | null
          last_reviewed_at?: string | null
          next_review_at: string
          objective_id?: string | null
          stage?: number
          student_id: string
          subject_id: string
          updated_at?: string
        }
        Update: {
          concept_id?: string
          created_at?: string
          id?: string
          last_result_correct?: boolean | null
          last_reviewed_at?: string | null
          next_review_at?: string
          objective_id?: string | null
          stage?: number
          student_id?: string
          subject_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      student_calendar_preferences: {
        Row: {
          daily_limit_minutes: number
          student_id: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          daily_limit_minutes?: number
          student_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          daily_limit_minutes?: number
          student_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      student_calendar_tasks: {
        Row: {
          assessment_id: string
          completed_at: string | null
          created_at: string
          id: string
          kind: string
          minutes: number
          reason: string
          resource_id: string | null
          scheduled_date: string
          status: string
          student_id: string
          task_key: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          kind: string
          minutes: number
          reason: string
          resource_id?: string | null
          scheduled_date: string
          status?: string
          student_id: string
          task_key: string
          title: string
          updated_at?: string
        }
        Update: {
          assessment_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          kind?: string
          minutes?: number
          reason?: string
          resource_id?: string | null
          scheduled_date?: string
          status?: string
          student_id?: string
          task_key?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_calendar_tasks_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "student_learning_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_calendar_tasks_assessment_owner_fkey"
            columns: ["student_id", "assessment_id"]
            isOneToOne: false
            referencedRelation: "student_learning_assessments"
            referencedColumns: ["student_id", "id"]
          },
          {
            foreignKeyName: "student_calendar_tasks_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      student_learning_assessments: {
        Row: {
          assessment_date: string
          available_minutes_per_day: number
          created_at: string
          id: string
          student_id: string
          subject_id: string | null
          subject_name: string
          title: string
          topic_ids: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_date: string
          available_minutes_per_day?: number
          created_at?: string
          id?: string
          student_id: string
          subject_id?: string | null
          subject_name: string
          title: string
          topic_ids?: string[]
          updated_at?: string
        }
        Update: {
          assessment_date?: string
          available_minutes_per_day?: number
          created_at?: string
          id?: string
          student_id?: string
          subject_id?: string | null
          subject_name?: string
          title?: string
          topic_ids?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_learning_assessments_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      student_mastery: {
        Row: {
          attempts_count: number | null
          child_id: string
          created_at: string | null
          first_attempt_at: string | null
          id: string
          last_attempt_at: string | null
          mastered_at: string | null
          mastery_score: number | null
          status: string
          success_criterion_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts_count?: number | null
          child_id: string
          created_at?: string | null
          first_attempt_at?: string | null
          id?: string
          last_attempt_at?: string | null
          mastered_at?: string | null
          mastery_score?: number | null
          status?: string
          success_criterion_id: string
          updated_at?: string | null
        }
        Update: {
          attempts_count?: number | null
          child_id?: string
          created_at?: string | null
          first_attempt_at?: string | null
          id?: string
          last_attempt_at?: string | null
          mastered_at?: string | null
          mastery_score?: number | null
          status?: string
          success_criterion_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_mastery_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_mastery_success_criterion_id_fkey"
            columns: ["success_criterion_id"]
            isOneToOne: false
            referencedRelation: "success_criteria"
            referencedColumns: ["id"]
          },
        ]
      }
      subdomains: {
        Row: {
          code: string | null
          domain: string | null
          domain_id_new: string | null
          id: number
          id_new: string
          label: string | null
          subdomain: string
          subject_id: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          domain?: string | null
          domain_id_new?: string | null
          id?: number
          id_new?: string
          label?: string | null
          subdomain: string
          subject_id?: string | null
        }
        Update: {
          code?: string | null
          domain?: string | null
          domain_id_new?: string | null
          id?: number
          id_new?: string
          label?: string | null
          subdomain?: string
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subdomains_domain_fkey"
            columns: ["domain"]
            isOneToOne: false
            referencedRelation: "domains"
            referencedColumns: ["domain"]
          },
          {
            foreignKeyName: "subdomains_domain_id_new_fkey"
            columns: ["domain_id_new"]
            isOneToOne: false
            referencedRelation: "domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subdomains_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      subject_prompt_assignments: {
        Row: {
          created_at: string | null
          id: string
          is_primary: boolean | null
          prompt_template_id: string | null
          subject_id: string
          usage_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_primary?: boolean | null
          prompt_template_id?: string | null
          subject_id: string
          usage_type: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_primary?: boolean | null
          prompt_template_id?: string | null
          subject_id?: string
          usage_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "subject_prompt_assignments_prompt_template_id_fkey"
            columns: ["prompt_template_id"]
            isOneToOne: false
            referencedRelation: "prompt_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          color_scheme: string
          country_code: string | null
          created_at: string
          display_context: string
          font_family: string
          font_size: number
          icon_color: string
          icon_image_url: string | null
          icon_name: string
          id: string
          is_active: boolean
          language: string | null
          lesson_font_family: string
          lesson_font_size: number
          lesson_text_color: string
          name: string
          order_index: number
          practice_font_family: string
          practice_font_size: number
          practice_text_color: string
          slug: string
          text_color: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color_scheme: string
          country_code?: string | null
          created_at?: string
          display_context?: string
          font_family?: string
          font_size?: number
          icon_color?: string
          icon_image_url?: string | null
          icon_name: string
          id?: string
          is_active?: boolean
          language?: string | null
          lesson_font_family?: string
          lesson_font_size?: number
          lesson_text_color?: string
          name: string
          order_index?: number
          practice_font_family?: string
          practice_font_size?: number
          practice_text_color?: string
          slug: string
          text_color?: string
          updated_at?: string
        }
        Update: {
          color_scheme?: string
          country_code?: string | null
          created_at?: string
          display_context?: string
          font_family?: string
          font_size?: number
          icon_color?: string
          icon_image_url?: string | null
          icon_name?: string
          id?: string
          is_active?: boolean
          language?: string | null
          lesson_font_family?: string
          lesson_font_size?: number
          lesson_text_color?: string
          name?: string
          order_index?: number
          practice_font_family?: string
          practice_font_size?: number
          practice_text_color?: string
          slug?: string
          text_color?: string
          updated_at?: string
        }
        Relationships: []
      }
      success_criteria: {
        Row: {
          created_at: string
          domain_id: string | null
          domain_id_uuid: string | null
          id: string
          id_new: string
          objective_id: string | null
          objective_id_uuid: string | null
          skill_id: string | null
          source: Database["public"]["Enums"]["content_source"]
          subdomain_id: string | null
          subdomain_id_uuid: string | null
          subject_id: string | null
          subject_id_uuid: string | null
          text: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain_id?: string | null
          domain_id_uuid?: string | null
          id: string
          id_new?: string
          objective_id?: string | null
          objective_id_uuid?: string | null
          skill_id?: string | null
          source?: Database["public"]["Enums"]["content_source"]
          subdomain_id?: string | null
          subdomain_id_uuid?: string | null
          subject_id?: string | null
          subject_id_uuid?: string | null
          text: string
        }
        Update: {
          created_at?: string
          domain_id?: string | null
          domain_id_uuid?: string | null
          id?: string
          id_new?: string
          objective_id?: string | null
          objective_id_uuid?: string | null
          skill_id?: string | null
          source?: Database["public"]["Enums"]["content_source"]
          subdomain_id?: string | null
          subdomain_id_uuid?: string | null
          subject_id?: string | null
          subject_id_uuid?: string | null
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "success_criteria_domain_id_uuid_fkey"
            columns: ["domain_id_uuid"]
            isOneToOne: false
            referencedRelation: "domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "success_criteria_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "success_criteria_objective_id_uuid_fkey"
            columns: ["objective_id_uuid"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id_new"]
          },
          {
            foreignKeyName: "success_criteria_subdomain_id_uuid_fkey"
            columns: ["subdomain_id_uuid"]
            isOneToOne: false
            referencedRelation: "subdomains"
            referencedColumns: ["id_new"]
          },
          {
            foreignKeyName: "success_criteria_subject_id_uuid_fkey"
            columns: ["subject_id_uuid"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          created_at: string
          difficulty: string | null
          domain_id: string | null
          domain_id_uuid: string | null
          id: string
          id_new: string
          rubric: string | null
          skill_id: string | null
          solution: string | null
          source: string | null
          stem: string
          subdomain_id: string | null
          subdomain_id_uuid: string | null
          subject_id: string | null
          subject_id_uuid: string | null
          success_criterion_id: string | null
          success_criterion_id_uuid: string | null
          tags: string[] | null
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          difficulty?: string | null
          domain_id?: string | null
          domain_id_uuid?: string | null
          id: string
          id_new?: string
          rubric?: string | null
          skill_id?: string | null
          solution?: string | null
          source?: string | null
          stem: string
          subdomain_id?: string | null
          subdomain_id_uuid?: string | null
          subject_id?: string | null
          subject_id_uuid?: string | null
          success_criterion_id?: string | null
          success_criterion_id_uuid?: string | null
          tags?: string[] | null
          type: string
        }
        Update: {
          created_at?: string
          difficulty?: string | null
          domain_id?: string | null
          domain_id_uuid?: string | null
          id?: string
          id_new?: string
          rubric?: string | null
          skill_id?: string | null
          solution?: string | null
          source?: string | null
          stem?: string
          subdomain_id?: string | null
          subdomain_id_uuid?: string | null
          subject_id?: string | null
          subject_id_uuid?: string | null
          success_criterion_id?: string | null
          success_criterion_id_uuid?: string | null
          tags?: string[] | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_domain_id_uuid_fkey"
            columns: ["domain_id_uuid"]
            isOneToOne: false
            referencedRelation: "domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_subdomain_id_uuid_fkey"
            columns: ["subdomain_id_uuid"]
            isOneToOne: false
            referencedRelation: "subdomains"
            referencedColumns: ["id_new"]
          },
          {
            foreignKeyName: "tasks_subject_id_uuid_fkey"
            columns: ["subject_id_uuid"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_success_criterion_id_fkey"
            columns: ["success_criterion_id"]
            isOneToOne: false
            referencedRelation: "success_criteria"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_success_criterion_id_uuid_fkey"
            columns: ["success_criterion_id_uuid"]
            isOneToOne: false
            referencedRelation: "success_criteria"
            referencedColumns: ["id_new"]
          },
        ]
      }
      teacher_review_share_tokens: {
        Row: {
          created_at: string
          expires_at: string | null
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: []
      }
      teachers: {
        Row: {
          created_at: string
          department: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          department?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      topic_lesson_versions: {
        Row: {
          created_at: string
          created_by: string
          id: string
          language: string
          lesson_content: NonNullable<Json>
          pedagogical_approval_notes: string | null
          pedagogical_approved_at: string | null
          pedagogical_approved_by: string | null
          published_at: string | null
          published_by: string | null
          rejection_reason: string | null
          status: string
          topic_id: string
          updated_at: string
          validated_at: string | null
          validated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          language?: string
          lesson_content: NonNullable<Json>
          pedagogical_approval_notes?: string | null
          pedagogical_approved_at?: string | null
          pedagogical_approved_by?: string | null
          published_at?: string | null
          published_by?: string | null
          rejection_reason?: string | null
          status?: string
          topic_id: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          language?: string
          lesson_content?: NonNullable<Json>
          pedagogical_approval_notes?: string | null
          pedagogical_approved_at?: string | null
          pedagogical_approved_by?: string | null
          published_at?: string | null
          published_by?: string | null
          rejection_reason?: string | null
          status?: string
          topic_id?: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "topic_lesson_versions_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topic_objective_links: {
        Row: {
          created_at: string
          id: string
          objective_id: string
          objective_id_uuid: string | null
          order_index: number
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          objective_id: string
          objective_id_uuid?: string | null
          order_index?: number
          topic_id: string
        }
        Update: {
          created_at?: string
          id?: string
          objective_id?: string
          objective_id_uuid?: string | null
          order_index?: number
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topic_objective_links_objective_id_uuid_fkey"
            columns: ["objective_id_uuid"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id_new"]
          },
          {
            foreignKeyName: "topic_objectives_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topic_objectives_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          category_id: string | null
          created_at: string
          curriculum_country_code: string | null
          curriculum_domain_id: string | null
          curriculum_domain_id_uuid: string | null
          curriculum_level_code: string | null
          curriculum_subdomain_id: string | null
          curriculum_subdomain_id_uuid: string | null
          curriculum_subject_id: string | null
          curriculum_subject_id_uuid: string | null
          description: string | null
          difficulty_level: number
          estimated_duration_minutes: number
          id: string
          is_active: boolean
          is_parent_topic: boolean
          keywords: string[] | null
          lesson_content: Json | null
          mastery_threshold: number
          name: string
          order_index: number
          parent_topic_id: string | null
          quiz_count: number
          sequence_order: number
          slug: string
          step_name: string | null
          updated_at: string
          video_count: number
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          curriculum_country_code?: string | null
          curriculum_domain_id?: string | null
          curriculum_domain_id_uuid?: string | null
          curriculum_level_code?: string | null
          curriculum_subdomain_id?: string | null
          curriculum_subdomain_id_uuid?: string | null
          curriculum_subject_id?: string | null
          curriculum_subject_id_uuid?: string | null
          description?: string | null
          difficulty_level?: number
          estimated_duration_minutes?: number
          id?: string
          is_active?: boolean
          is_parent_topic?: boolean
          keywords?: string[] | null
          lesson_content?: Json | null
          mastery_threshold?: number
          name: string
          order_index?: number
          parent_topic_id?: string | null
          quiz_count?: number
          sequence_order?: number
          slug: string
          step_name?: string | null
          updated_at?: string
          video_count?: number
        }
        Update: {
          category_id?: string | null
          created_at?: string
          curriculum_country_code?: string | null
          curriculum_domain_id?: string | null
          curriculum_domain_id_uuid?: string | null
          curriculum_level_code?: string | null
          curriculum_subdomain_id?: string | null
          curriculum_subdomain_id_uuid?: string | null
          curriculum_subject_id?: string | null
          curriculum_subject_id_uuid?: string | null
          description?: string | null
          difficulty_level?: number
          estimated_duration_minutes?: number
          id?: string
          is_active?: boolean
          is_parent_topic?: boolean
          keywords?: string[] | null
          lesson_content?: Json | null
          mastery_threshold?: number
          name?: string
          order_index?: number
          parent_topic_id?: string | null
          quiz_count?: number
          sequence_order?: number
          slug?: string
          step_name?: string | null
          updated_at?: string
          video_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_topics_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "learning_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topics_curriculum_domain_id_uuid_fkey"
            columns: ["curriculum_domain_id_uuid"]
            isOneToOne: false
            referencedRelation: "domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topics_curriculum_subdomain_id_uuid_fkey"
            columns: ["curriculum_subdomain_id_uuid"]
            isOneToOne: false
            referencedRelation: "subdomains"
            referencedColumns: ["id_new"]
          },
          {
            foreignKeyName: "topics_curriculum_subject_id_uuid_fkey"
            columns: ["curriculum_subject_id_uuid"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topics_parent_topic_id_fkey"
            columns: ["parent_topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      training_item_answers: {
        Row: {
          answer_text: string
          feedback: string | null
          guidance_feedback: string | null
          hint_level: number
          id: string
          is_correct: boolean | null
          item_id: string
          question_id: string
          submitted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer_text?: string
          feedback?: string | null
          guidance_feedback?: string | null
          hint_level?: number
          id?: string
          is_correct?: boolean | null
          item_id: string
          question_id: string
          submitted_at?: string
          user_id?: string
        }
        Update: {
          answer_text?: string
          feedback?: string | null
          guidance_feedback?: string | null
          hint_level?: number
          id?: string
          is_correct?: boolean | null
          item_id?: string
          question_id?: string
          submitted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_item_answers_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "exam_training_items"
            referencedColumns: ["id"]
          },
        ]
      }
      units: {
        Row: {
          domain: string
          duration_weeks: number | null
          id: string
          level: string
          subdomain: string
          title: string
        }
        ComputedFields: never
        Insert: {
          domain: string
          duration_weeks?: number | null
          id: string
          level: string
          subdomain: string
          title: string
        }
        Update: {
          domain?: string
          duration_weeks?: number | null
          id?: string
          level?: string
          subdomain?: string
          title?: string
        }
        Relationships: []
      }
      user_learning_progress: {
        Row: {
          category_id: string | null
          checkpoint_level_id: string | null
          checkpoint_state: NonNullable<Json>
          consecutive_correct: number
          created_at: string
          id: string
          last_watched_position_seconds: number
          lesson_version_id: string | null
          mastery_score: number
          progress_percentage: number
          progress_type: string
          quiz_score: number | null
          subject_id: string | null
          time_spent_seconds: number
          topic_id: string | null
          updated_at: string
          user_id: string
          video_id: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          checkpoint_level_id?: string | null
          checkpoint_state?: NonNullable<Json>
          consecutive_correct?: number
          created_at?: string
          id?: string
          last_watched_position_seconds?: number
          lesson_version_id?: string | null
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
          checkpoint_level_id?: string | null
          checkpoint_state?: NonNullable<Json>
          consecutive_correct?: number
          created_at?: string
          id?: string
          last_watched_position_seconds?: number
          lesson_version_id?: string | null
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
            foreignKeyName: "user_learning_progress_lesson_version_id_fkey"
            columns: ["lesson_version_id"]
            isOneToOne: false
            referencedRelation: "topic_lesson_versions"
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      admin_list_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          first_name: string
          last_name: string
          roles: string[]
          user_id: string
        }[]
      }
      admin_list_teacher_access: {
        Args: Record<PropertyKey, never>
        Returns: {
          approval_status: string
          class_count: number
          email: string
          first_name: string
          last_name: string
          teacher_enabled: boolean
          user_id: string
          user_type: string
        }[]
      }
      admin_set_role: {
        Args: { _role?: string; _target_user: string }
        Returns: undefined
      }
      admin_set_teacher_access: {
        Args: { _enabled: boolean; _target_user: string }
        Returns: undefined
      }
      approve_topic_lesson_version: {
        Args: { p_notes?: string; p_version_id: string }
        Returns: {
          created_at: string
          created_by: string
          id: string
          language: string
          lesson_content: NonNullable<Json>
          pedagogical_approval_notes: string | null
          pedagogical_approved_at: string | null
          pedagogical_approved_by: string | null
          published_at: string | null
          published_by: string | null
          rejection_reason: string | null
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
      create_teacher_class: {
        Args: {
          class_country: string
          class_level: string
          class_name: string
          class_subject: string
          class_year: string
        }
        Returns: Json
      }
      create_vault_secret: {
        Args: { secret_name: string; secret_value: string }
        Returns: undefined
      }
      current_school_year: { Args: { ref_date?: string }; Returns: string }
      family_bootstrap: { Args: Record<PropertyKey, never>; Returns: Json }
      family_current_learner: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      family_current_profile: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      family_lock: { Args: Record<PropertyKey, never>; Returns: undefined }
      family_parent_authorized: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      family_pin_reauth_attempt: {
        Args: { account: string; sid: string }
        Returns: boolean
      }
      family_profiles: { Args: Record<PropertyKey, never>; Returns: Json }
      family_select_child: { Args: { child: string }; Returns: Json }
      family_set_pin: {
        Args: { account: string; new_pin: string; sid: string }
        Returns: undefined
      }
      family_unlock_parent: { Args: { pin: string }; Returns: Json }
      get_model_with_fallback: {
        Args: Record<PropertyKey, never>
        Returns: {
          default_model_id: string
          fallback_primary_model_id: string
          fallback_secondary_model_id: string
        }[]
      }
      get_teacher_review_drafts: {
        Args: { p_token: string }
        Returns: {
          created_at: string
          curriculum_level_code: string
          id: string
          lesson_content: Json
          subject_name: string
          topic_id: string
          topic_name: string
        }[]
      }
      has_admin_permission: {
        Args: { _capability: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_guardian_of_child: {
        Args: { _child_user_id: string; _guardian_user_id: string }
        Returns: boolean
      }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      learner_homework: {
        Args: { action: string; input?: Json }
        Returns: Json
      }
      manage_class_invitation: {
        Args: { action: string; target_class: string }
        Returns: Json
      }
      publish_topic_lesson_version: {
        Args: { p_confirm?: boolean; p_topic_id: string; p_version_id: string }
        Returns: {
          created_at: string
          created_by: string
          id: string
          language: string
          lesson_content: NonNullable<Json>
          pedagogical_approval_notes: string | null
          pedagogical_approved_at: string | null
          pedagogical_approved_by: string | null
          published_at: string | null
          published_by: string | null
          rejection_reason: string | null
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
      teacher_class_roster: {
        Args: { target_class: string }
        Returns: {
          country_code: string
          enrolled_at: string
          first_name: string
          last_name: string
          level_code: string
          student_id: string
        }[]
      }
      teacher_homework: {
        Args: { action: string; class_key: string; input?: Json }
        Returns: Json
      }
      teacher_unique_student_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      use_class_invitation: {
        Args: { invite_code: string; redeem: boolean; target_child: string }
        Returns: Json
      }
      validate_unified_advanced_fraction_teaching_library_row: {
        Args: {
          p_artifact: Json
          p_convention: string
          p_country: string
          p_curriculum: string
          p_curriculum_version: string
          p_difficulty: string
          p_grade: string
          p_language: string
          p_method: string
          p_objective: string
          p_objective_id: string
          p_schema_version: string
          p_signature: string
        }
        Returns: undefined
      }
      validate_unified_fraction_teaching_library_row: {
        Args: {
          p_artifact: Json
          p_convention: string
          p_country: string
          p_curriculum: string
          p_curriculum_version: string
          p_difficulty: string
          p_grade: string
          p_language: string
          p_method: string
          p_objective: string
          p_objective_id: string
          p_schema_version: string
          p_signature: string
        }
        Returns: undefined
      }
      validate_unified_geometry_teaching_library_row: {
        Args: {
          p_artifact: Json
          p_convention: string
          p_country: string
          p_curriculum: string
          p_curriculum_version: string
          p_difficulty: string
          p_family: string
          p_grade: string
          p_language: string
          p_method: string
          p_objective: string
          p_objective_id: string
          p_schema_version: string
          p_signature: string
        }
        Returns: undefined
      }
      validate_unified_numeric_teaching_library_row: {
        Args: {
          p_artifact: Json
          p_convention: string
          p_country: string
          p_curriculum: string
          p_curriculum_version: string
          p_difficulty: string
          p_grade: string
          p_language: string
          p_method: string
          p_objective: string
          p_objective_id: string
          p_schema_version: string
          p_signature: string
        }
        Returns: undefined
      }
      validate_unified_phase7_teaching_library_row: {
        Args: {
          p_artifact: Json
          p_convention: string
          p_country: string
          p_curriculum: string
          p_curriculum_version: string
          p_difficulty: string
          p_family: string
          p_grade: string
          p_language: string
          p_method: string
          p_objective: string
          p_objective_id: string
          p_schema_version: string
          p_signature: string
        }
        Returns: undefined
      }
      validate_unified_teaching_library_row: {
        Args: {
          p_artifact: Json
          p_convention: string
          p_country: string
          p_curriculum: string
          p_curriculum_version: string
          p_difficulty: string
          p_grade: string
          p_language: string
          p_method: string
          p_objective: string
          p_objective_id: string
          p_schema_version: string
          p_signature: string
        }
        Returns: undefined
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
