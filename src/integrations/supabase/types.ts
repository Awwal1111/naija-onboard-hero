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
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      account_restrictions: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          lift_reason: string | null
          lifted_at: string | null
          lifted_by: string | null
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          lift_reason?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          reason: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          lift_reason?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      action_restrictions: {
        Row: {
          action_name: string
          created_at: string
          description: string | null
          id: string
          required_level: string
        }
        ComputedFields: never
        Insert: {
          action_name: string
          created_at?: string
          description?: string | null
          id?: string
          required_level?: string
        }
        Update: {
          action_name?: string
          created_at?: string
          description?: string | null
          id?: string
          required_level?: string
        }
        Relationships: []
      }
      admin_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invitation_token: string
          invited_by: string
          role: Database["public"]["Enums"]["user_role"]
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invitation_token: string
          invited_by: string
          role: Database["public"]["Enums"]["user_role"]
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invitation_token?: string
          invited_by?: string
          role?: Database["public"]["Enums"]["user_role"]
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      admin_stats: {
        Row: {
          active_users: number
          created_at: string
          id: string
          new_signups: number
          pending_applications: number
          stat_date: string
          total_experts: number
          total_jobs: number
          total_posts: number
          total_revenue: number
          total_transactions: number
          total_users: number
          total_wallet_balance: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_users?: number
          created_at?: string
          id?: string
          new_signups?: number
          pending_applications?: number
          stat_date?: string
          total_experts?: number
          total_jobs?: number
          total_posts?: number
          total_revenue?: number
          total_transactions?: number
          total_users?: number
          total_wallet_balance?: number
          updated_at?: string
        }
        Update: {
          active_users?: number
          created_at?: string
          id?: string
          new_signups?: number
          pending_applications?: number
          stat_date?: string
          total_experts?: number
          total_jobs?: number
          total_posts?: number
          total_revenue?: number
          total_transactions?: number
          total_users?: number
          total_wallet_balance?: number
          updated_at?: string
        }
        Relationships: []
      }
      admin_wallet: {
        Row: {
          balance: number
          id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          id?: never
          updated_at?: string
        }
        Update: {
          balance?: number
          id?: never
          updated_at?: string
        }
        Relationships: []
      }
      ads: {
        Row: {
          click_count: number
          created_at: string
          created_by: string | null
          description: string | null
          end_date: string | null
          id: string
          image_url: string
          impression_count: number
          is_active: boolean
          link_url: string
          placement: string
          priority: number
          start_date: string | null
          target_pages: string[] | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          click_count?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string | null
          id?: string
          image_url: string
          impression_count?: number
          is_active?: boolean
          link_url: string
          placement?: string
          priority?: number
          start_date?: string | null
          target_pages?: string[] | null
          title: string
          updated_at?: string
        }
        Update: {
          click_count?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string | null
          id?: string
          image_url?: string
          impression_count?: number
          is_active?: boolean
          link_url?: string
          placement?: string
          priority?: number
          start_date?: string | null
          target_pages?: string[] | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_copilot_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          is_saved: boolean
          media_url: string | null
          message_type: string | null
          metadata: Json | null
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          is_saved?: boolean
          media_url?: string | null
          message_type?: string | null
          metadata?: Json | null
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          is_saved?: boolean
          media_url?: string | null
          message_type?: string | null
          metadata?: Json | null
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_copilot_saved: {
        Row: {
          content: string
          created_at: string
          id: string
          media_url: string | null
          message_id: string | null
          metadata: Json | null
          output_type: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          media_url?: string | null
          message_id?: string | null
          metadata?: Json | null
          output_type: string
          title: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          media_url?: string | null
          message_id?: string | null
          metadata?: Json | null
          output_type?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_copilot_saved_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "ai_copilot_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_copilot_settings: {
        Row: {
          client_mode: boolean
          copilot_name: string
          created_at: string
          expertise: string
          id: string
          is_visible: boolean
          memory_enabled: boolean
          tone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_mode?: boolean
          copilot_name?: string
          created_at?: string
          expertise?: string
          id?: string
          is_visible?: boolean
          memory_enabled?: boolean
          tone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_mode?: boolean
          copilot_name?: string
          created_at?: string
          expertise?: string
          id?: string
          is_visible?: boolean
          memory_enabled?: boolean
          tone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_moderation_logs: {
        Row: {
          action_taken: string
          content_flagged: string | null
          created_at: string
          group_id: string | null
          id: string
          message_id: string | null
          severity: string
          user_id: string
          violation_type: string
        }
        ComputedFields: never
        Insert: {
          action_taken: string
          content_flagged?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          message_id?: string | null
          severity: string
          user_id: string
          violation_type: string
        }
        Update: {
          action_taken?: string
          content_flagged?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          message_id?: string | null
          severity?: string
          user_id?: string
          violation_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_moderation_logs_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_moderation_logs_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "group_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_request_usage: {
        Row: {
          request_count: number
          updated_at: string
          user_id: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          request_count?: number
          updated_at?: string
          user_id: string
          window_started_at?: string
        }
        Update: {
          request_count?: number
          updated_at?: string
          user_id?: string
          window_started_at?: string
        }
        Relationships: []
      }
      api_idempotency: {
        Row: {
          api_key_hash: string
          created_at: string
          developer_id: string
          endpoint: string
          id: string
          idempotency_key: string
          request_hash: string
          response_body: NonNullable<Json>
          status_code: number
        }
        ComputedFields: never
        Insert: {
          api_key_hash: string
          created_at?: string
          developer_id: string
          endpoint: string
          id?: string
          idempotency_key: string
          request_hash: string
          response_body: NonNullable<Json>
          status_code: number
        }
        Update: {
          api_key_hash?: string
          created_at?: string
          developer_id?: string
          endpoint?: string
          id?: string
          idempotency_key?: string
          request_hash?: string
          response_body?: NonNullable<Json>
          status_code?: number
        }
        Relationships: []
      }
      api_rate_buckets: {
        Row: {
          endpoint: string
          request_count: number
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          endpoint: string
          request_count?: number
          user_id: string
          window_start: string
        }
        Update: {
          endpoint?: string
          request_count?: number
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      api_rate_limits: {
        Row: {
          created_at: string
          id: string
          plan_name: string
          requests_per_day: number
          requests_per_minute: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          plan_name: string
          requests_per_day?: number
          requests_per_minute?: number
        }
        Update: {
          created_at?: string
          id?: string
          plan_name?: string
          requests_per_day?: number
          requests_per_minute?: number
        }
        Relationships: []
      }
      api_sales_inquiries: {
        Row: {
          admin_notes: string | null
          company_name: string | null
          contact_name: string
          created_at: string | null
          email: string
          expected_volume: string | null
          id: string
          message: string | null
          phone: string | null
          status: string | null
          updated_at: string | null
          use_case: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          company_name?: string | null
          contact_name: string
          created_at?: string | null
          email: string
          expected_volume?: string | null
          id?: string
          message?: string | null
          phone?: string | null
          status?: string | null
          updated_at?: string | null
          use_case?: string | null
          user_id?: string | null
        }
        Update: {
          admin_notes?: string | null
          company_name?: string | null
          contact_name?: string
          created_at?: string | null
          email?: string
          expected_volume?: string | null
          id?: string
          message?: string | null
          phone?: string | null
          status?: string | null
          updated_at?: string | null
          use_case?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      api_usage: {
        Row: {
          api_key: string
          cost_nc: number | null
          created_at: string
          endpoint: string
          external_service: string | null
          id: string
          is_sandbox: boolean
          markup_nc: number | null
          method: string
          response_time_ms: number | null
          status_code: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          api_key: string
          cost_nc?: number | null
          created_at?: string
          endpoint: string
          external_service?: string | null
          id?: string
          is_sandbox?: boolean
          markup_nc?: number | null
          method: string
          response_time_ms?: number | null
          status_code?: number | null
          user_id: string
        }
        Update: {
          api_key?: string
          cost_nc?: number | null
          created_at?: string
          endpoint?: string
          external_service?: string | null
          id?: string
          is_sandbox?: boolean
          markup_nc?: number | null
          method?: string
          response_time_ms?: number | null
          status_code?: number | null
          user_id?: string
        }
        Relationships: []
      }
      article_submissions: {
        Row: {
          article_id: string
          created_at: string
          id: string
          reviewed_at: string | null
          reviewed_by: string | null
          screenshot_url: string | null
          short_note: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          article_id: string
          created_at?: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          screenshot_url?: string | null
          short_note: string
          status?: string
          user_id: string
        }
        Update: {
          article_id?: string
          created_at?: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          screenshot_url?: string | null
          short_note?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "article_submissions_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      articles: {
        Row: {
          approved_submissions: number
          article_url: string
          created_at: string
          created_by: string | null
          description: string
          id: string
          reward_amount: number
          status: string
          submission_instructions: string | null
          title: string
          total_submissions: number
        }
        ComputedFields: never
        Insert: {
          approved_submissions?: number
          article_url: string
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          reward_amount?: number
          status?: string
          submission_instructions?: string | null
          title: string
          total_submissions?: number
        }
        Update: {
          approved_submissions?: number
          article_url?: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          reward_amount?: number
          status?: string
          submission_instructions?: string | null
          title?: string
          total_submissions?: number
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          id: string
          ip_address: unknown
          metadata: Json | null
          record_id: string | null
          table_name: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          ip_address?: unknown
          metadata?: Json | null
          record_id?: string | null
          table_name: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          ip_address?: unknown
          metadata?: Json | null
          record_id?: string | null
          table_name?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      blocked_users: {
        Row: {
          blocked_id: string | null
          blocker_id: string | null
          created_at: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          blocked_id?: string | null
          blocker_id?: string | null
          created_at?: string | null
          id?: string
        }
        Update: {
          blocked_id?: string | null
          blocker_id?: string | null
          created_at?: string | null
          id?: string
        }
        Relationships: []
      }
      call_history: {
        Row: {
          call_type: string
          caller_id: string
          created_at: string
          duration_seconds: number | null
          ended_at: string | null
          id: string
          receiver_id: string
          started_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          call_type: string
          caller_id: string
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          receiver_id: string
          started_at?: string | null
          status: string
        }
        Update: {
          call_type?: string
          caller_id?: string
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          receiver_id?: string
          started_at?: string | null
          status?: string
        }
        Relationships: []
      }
      chat_intro_requests: {
        Row: {
          created_at: string
          id: string
          message: string
          recipient_id: string
          responded_at: string | null
          sender_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          recipient_id: string
          responded_at?: string | null
          sender_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          recipient_id?: string
          responded_at?: string | null
          sender_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      chats: {
        Row: {
          created_at: string
          id: string
          updated_at: string
          user1_id: string
          user2_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          updated_at?: string
          user1_id: string
          user2_id: string
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
          user1_id?: string
          user2_id?: string
        }
        Relationships: []
      }
      class_participants: {
        Row: {
          amount_paid: number
          class_id: string
          id: string
          is_active: boolean | null
          joined_at: string | null
          left_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          class_id: string
          id?: string
          is_active?: boolean | null
          joined_at?: string | null
          left_at?: string | null
          user_id: string
        }
        Update: {
          amount_paid?: number
          class_id?: string
          id?: string
          is_active?: boolean | null
          joined_at?: string | null
          left_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_participants_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "expert_classes"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_views: {
        Row: {
          comment_id: string
          created_at: string
          id: string
          user_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          id?: string
          user_id: string
          viewed_at?: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          id?: string
          user_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_views_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_analytics: {
        Row: {
          button_type: string
          created_at: string
          id: string
          source_context: string | null
          source_page: string | null
          target_user_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          button_type: string
          created_at?: string
          id?: string
          source_context?: string | null
          source_page?: string | null
          target_user_id: string
          user_id: string
        }
        Update: {
          button_type?: string
          created_at?: string
          id?: string
          source_context?: string | null
          source_page?: string | null
          target_user_id?: string
          user_id?: string
        }
        Relationships: []
      }
      connection_requests: {
        Row: {
          created_at: string
          id: string
          requested_id: string
          requester_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          requested_id: string
          requester_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          requested_id?: string
          requester_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      connection_suggestions: {
        Row: {
          created_at: string | null
          id: string
          score: number | null
          suggested_user_id: string
          suggestion_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          score?: number | null
          suggested_user_id: string
          suggestion_type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          score?: number | null
          suggested_user_id?: string
          suggestion_type?: string
          user_id?: string
        }
        Relationships: []
      }
      connections: {
        Row: {
          created_at: string
          id: string
          status: string
          user1_id: string
          user2_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          status?: string
          user1_id: string
          user2_id: string
        }
        Update: {
          created_at?: string
          id?: string
          status?: string
          user1_id?: string
          user2_id?: string
        }
        Relationships: []
      }
      contest_activities: {
        Row: {
          activity_type: string
          contest_id: string
          created_at: string | null
          description: string | null
          id: string
          metadata: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          contest_id: string
          created_at?: string | null
          description?: string | null
          id?: string
          metadata?: Json | null
          user_id: string
        }
        Update: {
          activity_type?: string
          contest_id?: string
          created_at?: string | null
          description?: string | null
          id?: string
          metadata?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contest_activities_contest_id_fkey"
            columns: ["contest_id"]
            isOneToOne: false
            referencedRelation: "contests"
            referencedColumns: ["id"]
          },
        ]
      }
      contest_submissions: {
        Row: {
          client_feedback: string | null
          client_rating: number | null
          contest_id: string
          created_at: string | null
          description: string | null
          file_urls: string[]
          freelancer_id: string
          id: string
          preview_url: string | null
          status: string | null
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          client_feedback?: string | null
          client_rating?: number | null
          contest_id: string
          created_at?: string | null
          description?: string | null
          file_urls: string[]
          freelancer_id: string
          id?: string
          preview_url?: string | null
          status?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          client_feedback?: string | null
          client_rating?: number | null
          contest_id?: string
          created_at?: string | null
          description?: string | null
          file_urls?: string[]
          freelancer_id?: string
          id?: string
          preview_url?: string | null
          status?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contest_submissions_contest_id_fkey"
            columns: ["contest_id"]
            isOneToOne: false
            referencedRelation: "contests"
            referencedColumns: ["id"]
          },
        ]
      }
      contests: {
        Row: {
          category: string
          client_id: string
          created_at: string | null
          deadline: string
          description: string
          escrow_amount_held: number | null
          escrow_funded: boolean | null
          escrow_transaction_id: string | null
          id: string
          max_submissions: number | null
          prize_amount: number
          prize_distributed_at: string | null
          prize_distribution_status: string | null
          requirements: string[] | null
          status: string | null
          style_preferences: string[] | null
          title: string
          updated_at: string | null
          winner_id: string | null
          winning_submission_id: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          client_id: string
          created_at?: string | null
          deadline: string
          description: string
          escrow_amount_held?: number | null
          escrow_funded?: boolean | null
          escrow_transaction_id?: string | null
          id?: string
          max_submissions?: number | null
          prize_amount: number
          prize_distributed_at?: string | null
          prize_distribution_status?: string | null
          requirements?: string[] | null
          status?: string | null
          style_preferences?: string[] | null
          title: string
          updated_at?: string | null
          winner_id?: string | null
          winning_submission_id?: string | null
        }
        Update: {
          category?: string
          client_id?: string
          created_at?: string | null
          deadline?: string
          description?: string
          escrow_amount_held?: number | null
          escrow_funded?: boolean | null
          escrow_transaction_id?: string | null
          id?: string
          max_submissions?: number | null
          prize_amount?: number
          prize_distributed_at?: string | null
          prize_distribution_status?: string | null
          requirements?: string[] | null
          status?: string | null
          style_preferences?: string[] | null
          title?: string
          updated_at?: string | null
          winner_id?: string | null
          winning_submission_id?: string | null
        }
        Relationships: []
      }
      course_enrollments: {
        Row: {
          amount: number
          course_id: string
          created_at: string | null
          escrow_status: string
          id: string
          instructor_amount: number
          platform_fee: number
          refunded_at: string | null
          release_due_at: string | null
          released_at: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          course_id: string
          created_at?: string | null
          escrow_status?: string
          id?: string
          instructor_amount?: number
          platform_fee?: number
          refunded_at?: string | null
          release_due_at?: string | null
          released_at?: string | null
          student_id: string
        }
        Update: {
          amount?: number
          course_id?: string
          created_at?: string | null
          escrow_status?: string
          id?: string
          instructor_amount?: number
          platform_fee?: number
          refunded_at?: string | null
          release_due_at?: string | null
          released_at?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_final_exams: {
        Row: {
          course_id: string
          created_at: string
          id: string
          is_randomized: boolean | null
          max_attempts: number | null
          pass_percentage: number | null
          time_limit_minutes: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          is_randomized?: boolean | null
          max_attempts?: number | null
          pass_percentage?: number | null
          time_limit_minutes?: number | null
          title?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          is_randomized?: boolean | null
          max_attempts?: number | null
          pass_percentage?: number | null
          time_limit_minutes?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_final_exams_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_practical_tasks: {
        Row: {
          ai_review_enabled: boolean | null
          course_id: string
          created_at: string
          description: string
          example_submission: string | null
          id: string
          instructions: string | null
          submission_types: Json | null
          title: string
        }
        ComputedFields: never
        Insert: {
          ai_review_enabled?: boolean | null
          course_id: string
          created_at?: string
          description: string
          example_submission?: string | null
          id?: string
          instructions?: string | null
          submission_types?: Json | null
          title: string
        }
        Update: {
          ai_review_enabled?: boolean | null
          course_id?: string
          created_at?: string
          description?: string
          example_submission?: string | null
          id?: string
          instructions?: string | null
          submission_types?: Json | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_practical_tasks_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_progress: {
        Row: {
          completed_at: string | null
          completed_lessons: Json | null
          course_id: string
          created_at: string | null
          id: string
          last_accessed_at: string | null
          progress_percentage: number | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completed_lessons?: Json | null
          course_id: string
          created_at?: string | null
          id?: string
          last_accessed_at?: string | null
          progress_percentage?: number | null
          student_id: string
        }
        Update: {
          completed_at?: string | null
          completed_lessons?: Json | null
          course_id?: string
          created_at?: string | null
          id?: string
          last_accessed_at?: string | null
          progress_percentage?: number | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_progress_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_reviews: {
        Row: {
          course_id: string
          created_at: string | null
          id: string
          rating: number
          review_text: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string | null
          id?: string
          rating: number
          review_text?: string | null
          student_id: string
        }
        Update: {
          course_id?: string
          created_at?: string | null
          id?: string
          rating?: number
          review_text?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_reviews_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_reviews_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "course_reviews_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      course_sections: {
        Row: {
          course_id: string
          created_at: string
          description: string | null
          id: string
          is_locked: boolean | null
          order_index: number
          title: string
          updated_at: string
          video_duration_minutes: number | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          description?: string | null
          id?: string
          is_locked?: boolean | null
          order_index?: number
          title: string
          updated_at?: string
          video_duration_minutes?: number | null
          video_url?: string | null
        }
        Update: {
          course_id?: string
          created_at?: string
          description?: string | null
          id?: string
          is_locked?: boolean | null
          order_index?: number
          title?: string
          updated_at?: string
          video_duration_minutes?: number | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_sections_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          average_rating: number | null
          certificate_included: boolean | null
          course_category: string | null
          course_urls: NonNullable<Json>
          created_at: string | null
          curriculum: Json | null
          description: string
          duration_hours: number | null
          enrollment_count: number | null
          id: string
          instructor_bio: string | null
          instructor_credentials: string | null
          instructor_name: string | null
          is_demo: boolean | null
          language: string | null
          learning_objectives: Json | null
          level: string | null
          lifetime_access: boolean | null
          materials_included: Json | null
          moderated_at: string | null
          moderation_note: string | null
          moderation_status: string
          money_back_guarantee: boolean | null
          prerequisites: string | null
          price: number
          review_count: number | null
          status: Database["public"]["Enums"]["course_status"] | null
          subtitle_languages: Json | null
          target_audience: string | null
          thumbnail_url: string | null
          title: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          average_rating?: number | null
          certificate_included?: boolean | null
          course_category?: string | null
          course_urls?: NonNullable<Json>
          created_at?: string | null
          curriculum?: Json | null
          description: string
          duration_hours?: number | null
          enrollment_count?: number | null
          id?: string
          instructor_bio?: string | null
          instructor_credentials?: string | null
          instructor_name?: string | null
          is_demo?: boolean | null
          language?: string | null
          learning_objectives?: Json | null
          level?: string | null
          lifetime_access?: boolean | null
          materials_included?: Json | null
          moderated_at?: string | null
          moderation_note?: string | null
          moderation_status?: string
          money_back_guarantee?: boolean | null
          prerequisites?: string | null
          price: number
          review_count?: number | null
          status?: Database["public"]["Enums"]["course_status"] | null
          subtitle_languages?: Json | null
          target_audience?: string | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          average_rating?: number | null
          certificate_included?: boolean | null
          course_category?: string | null
          course_urls?: NonNullable<Json>
          created_at?: string | null
          curriculum?: Json | null
          description?: string
          duration_hours?: number | null
          enrollment_count?: number | null
          id?: string
          instructor_bio?: string | null
          instructor_credentials?: string | null
          instructor_name?: string | null
          is_demo?: boolean | null
          language?: string | null
          learning_objectives?: Json | null
          level?: string | null
          lifetime_access?: boolean | null
          materials_included?: Json | null
          moderated_at?: string | null
          moderation_note?: string | null
          moderation_status?: string
          money_back_guarantee?: boolean | null
          prerequisites?: string | null
          price?: number
          review_count?: number | null
          status?: Database["public"]["Enums"]["course_status"] | null
          subtitle_languages?: Json | null
          target_audience?: string | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "courses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      crypto_transactions: {
        Row: {
          completed_at: string | null
          created_at: string | null
          crypto_amount: number
          crypto_currency: string
          error_message: string | null
          exchange_rate: number
          id: string
          naira_amount: number
          nc_amount: number
          status: string
          transaction_type: string
          tx_hash: string | null
          user_id: string
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          crypto_amount: number
          crypto_currency: string
          error_message?: string | null
          exchange_rate: number
          id?: string
          naira_amount: number
          nc_amount: number
          status?: string
          transaction_type: string
          tx_hash?: string | null
          user_id: string
          wallet_address: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          crypto_amount?: number
          crypto_currency?: string
          error_message?: string | null
          exchange_rate?: number
          id?: string
          naira_amount?: number
          nc_amount?: number
          status?: string
          transaction_type?: string
          tx_hash?: string | null
          user_id?: string
          wallet_address?: string
        }
        Relationships: []
      }
      daily_signins: {
        Row: {
          created_at: string
          id: string
          reward_amount: number
          signin_date: string
          streak_bonus: number | null
          streak_count: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reward_amount?: number
          signin_date?: string
          streak_bonus?: number | null
          streak_count?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reward_amount?: number
          signin_date?: string
          streak_bonus?: number | null
          streak_count?: number | null
          user_id?: string
        }
        Relationships: []
      }
      developer_charge_sessions: {
        Row: {
          amount: number
          completed_at: string | null
          created_at: string
          currency: string
          description: string | null
          developer_id: string
          expires_at: string
          external_user_email: string | null
          external_user_id: string | null
          id: string
          metadata: NonNullable<Json>
          payer_user_id: string | null
          redirect_url: string | null
          reference: string | null
          session_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          completed_at?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          developer_id: string
          expires_at?: string
          external_user_email?: string | null
          external_user_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          payer_user_id?: string | null
          redirect_url?: string | null
          reference?: string | null
          session_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          completed_at?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          developer_id?: string
          expires_at?: string
          external_user_email?: string | null
          external_user_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          payer_user_id?: string | null
          redirect_url?: string | null
          reference?: string | null
          session_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      developer_escrows: {
        Row: {
          amount: number
          auto_release_at: string | null
          created_at: string
          currency: string | null
          description: string | null
          developer_id: string
          dispute_reason: string | null
          disputed_at: string | null
          escrow_id: string
          funded_at: string | null
          held_amount: number
          id: string
          inspection_period_days: number
          payee_email: string | null
          payee_external_id: string
          payee_user_id: string | null
          payer_external_id: string
          payout_reference: string | null
          refund_reason: string | null
          refunded_at: string | null
          released_at: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          auto_release_at?: string | null
          created_at?: string
          currency?: string | null
          description?: string | null
          developer_id: string
          dispute_reason?: string | null
          disputed_at?: string | null
          escrow_id: string
          funded_at?: string | null
          held_amount?: number
          id?: string
          inspection_period_days?: number
          payee_email?: string | null
          payee_external_id: string
          payee_user_id?: string | null
          payer_external_id: string
          payout_reference?: string | null
          refund_reason?: string | null
          refunded_at?: string | null
          released_at?: string | null
          status?: string | null
        }
        Update: {
          amount?: number
          auto_release_at?: string | null
          created_at?: string
          currency?: string | null
          description?: string | null
          developer_id?: string
          dispute_reason?: string | null
          disputed_at?: string | null
          escrow_id?: string
          funded_at?: string | null
          held_amount?: number
          id?: string
          inspection_period_days?: number
          payee_email?: string | null
          payee_external_id?: string
          payee_user_id?: string | null
          payer_external_id?: string
          payout_reference?: string | null
          refund_reason?: string | null
          refunded_at?: string | null
          released_at?: string | null
          status?: string | null
        }
        Relationships: []
      }
      developer_ramp_sessions: {
        Row: {
          completed_at: string | null
          created_at: string
          destination_address: string | null
          developer_id: string
          expires_at: string
          external_user_email: string | null
          external_user_id: string | null
          fiat_amount: number | null
          id: string
          metadata: Json | null
          naijalancers_user_id: string | null
          redirect_url: string | null
          reference: string | null
          session_id: string
          status: string
          token: string
          token_amount: number | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          destination_address?: string | null
          developer_id: string
          expires_at?: string
          external_user_email?: string | null
          external_user_id?: string | null
          fiat_amount?: number | null
          id?: string
          metadata?: Json | null
          naijalancers_user_id?: string | null
          redirect_url?: string | null
          reference?: string | null
          session_id: string
          status?: string
          token?: string
          token_amount?: number | null
          type: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          destination_address?: string | null
          developer_id?: string
          expires_at?: string
          external_user_email?: string | null
          external_user_id?: string | null
          fiat_amount?: number | null
          id?: string
          metadata?: Json | null
          naijalancers_user_id?: string | null
          redirect_url?: string | null
          reference?: string | null
          session_id?: string
          status?: string
          token?: string
          token_amount?: number | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      developer_video_rooms: {
        Row: {
          created_at: string
          developer_id: string
          ended_at: string | null
          features: Json | null
          id: string
          max_participants: number | null
          room_id: string
          room_name: string
          status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          developer_id: string
          ended_at?: string | null
          features?: Json | null
          id?: string
          max_participants?: number | null
          room_id: string
          room_name: string
          status?: string | null
        }
        Update: {
          created_at?: string
          developer_id?: string
          ended_at?: string | null
          features?: Json | null
          id?: string
          max_participants?: number | null
          room_id?: string
          room_name?: string
          status?: string | null
        }
        Relationships: []
      }
      developer_wallets: {
        Row: {
          created_at: string
          developer_id: string
          encrypted_private_key: string
          external_user_id: string
          id: string
          updated_at: string
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          developer_id: string
          encrypted_private_key: string
          external_user_id: string
          id?: string
          updated_at?: string
          wallet_address: string
        }
        Update: {
          created_at?: string
          developer_id?: string
          encrypted_private_key?: string
          external_user_id?: string
          id?: string
          updated_at?: string
          wallet_address?: string
        }
        Relationships: []
      }
      developer_webhooks: {
        Row: {
          created_at: string
          description: string | null
          developer_id: string
          events: string[]
          failure_count: number | null
          id: string
          is_active: boolean | null
          last_triggered_at: string | null
          updated_at: string
          webhook_secret: string
          webhook_url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          developer_id: string
          events?: string[]
          failure_count?: number | null
          id?: string
          is_active?: boolean | null
          last_triggered_at?: string | null
          updated_at?: string
          webhook_secret: string
          webhook_url: string
        }
        Update: {
          created_at?: string
          description?: string | null
          developer_id?: string
          events?: string[]
          failure_count?: number | null
          id?: string
          is_active?: boolean | null
          last_triggered_at?: string | null
          updated_at?: string
          webhook_secret?: string
          webhook_url?: string
        }
        Relationships: []
      }
      digital_product_purchases: {
        Row: {
          amount: number
          buyer_id: string
          created_at: string | null
          id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          buyer_id: string
          created_at?: string | null
          id?: string
          product_id: string
        }
        Update: {
          amount?: number
          buyer_id?: string
          created_at?: string | null
          id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "digital_product_purchases_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "digital_products"
            referencedColumns: ["id"]
          },
        ]
      }
      digital_products: {
        Row: {
          average_rating: number | null
          category: Database["public"]["Enums"]["digital_product_category"]
          compatibility: string | null
          created_at: string | null
          demo_url: string | null
          description: string
          detailed_description: string | null
          download_count: number | null
          features: Json | null
          file_format: string | null
          file_size: string | null
          file_url: string | null
          id: string
          instant_download: boolean | null
          is_demo: boolean | null
          is_verified: boolean | null
          license_type: string | null
          preview_url: string | null
          price: number
          refund_policy: string | null
          requirements: string | null
          review_count: number | null
          status: string | null
          support_included: boolean | null
          title: string
          update_history: Json | null
          updated_at: string | null
          user_id: string
          version: string | null
        }
        ComputedFields: never
        Insert: {
          average_rating?: number | null
          category: Database["public"]["Enums"]["digital_product_category"]
          compatibility?: string | null
          created_at?: string | null
          demo_url?: string | null
          description: string
          detailed_description?: string | null
          download_count?: number | null
          features?: Json | null
          file_format?: string | null
          file_size?: string | null
          file_url?: string | null
          id?: string
          instant_download?: boolean | null
          is_demo?: boolean | null
          is_verified?: boolean | null
          license_type?: string | null
          preview_url?: string | null
          price: number
          refund_policy?: string | null
          requirements?: string | null
          review_count?: number | null
          status?: string | null
          support_included?: boolean | null
          title: string
          update_history?: Json | null
          updated_at?: string | null
          user_id: string
          version?: string | null
        }
        Update: {
          average_rating?: number | null
          category?: Database["public"]["Enums"]["digital_product_category"]
          compatibility?: string | null
          created_at?: string | null
          demo_url?: string | null
          description?: string
          detailed_description?: string | null
          download_count?: number | null
          features?: Json | null
          file_format?: string | null
          file_size?: string | null
          file_url?: string | null
          id?: string
          instant_download?: boolean | null
          is_demo?: boolean | null
          is_verified?: boolean | null
          license_type?: string | null
          preview_url?: string | null
          price?: number
          refund_policy?: string | null
          requirements?: string | null
          review_count?: number | null
          status?: string | null
          support_included?: boolean | null
          title?: string
          update_history?: Json | null
          updated_at?: string | null
          user_id?: string
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "digital_products_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "digital_products_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      disputed_chat_snapshots: {
        Row: {
          created_at: string
          id: string
          message_text: string
          safepay_id: string | null
          sender_id: string | null
          snapshot_created_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at: string
          id?: string
          message_text: string
          safepay_id?: string | null
          sender_id?: string | null
          snapshot_created_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          message_text?: string
          safepay_id?: string | null
          sender_id?: string | null
          snapshot_created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "disputed_chat_snapshots_safepay_id_fkey"
            columns: ["safepay_id"]
            isOneToOne: false
            referencedRelation: "safepay_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      donations: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          message: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string | null
          id?: string
          message?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          message?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "donations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "donations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      emergency_requests: {
        Row: {
          admin_notes: string | null
          amount_requested: number
          approved_at: string | null
          approved_by: string | null
          created_at: string | null
          disbursed_at: string | null
          id: string
          reason: string
          status: Database["public"]["Enums"]["emergency_status"] | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          amount_requested: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string | null
          disbursed_at?: string | null
          id?: string
          reason: string
          status?: Database["public"]["Enums"]["emergency_status"] | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          amount_requested?: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string | null
          disbursed_at?: string | null
          id?: string
          reason?: string
          status?: Database["public"]["Enums"]["emergency_status"] | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emergency_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "emergency_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      escrow_payments: {
        Row: {
          amount: number
          client_id: string
          created_at: string
          expert_id: string
          id: string
          job_id: string
          refunded_at: string | null
          released_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_id: string
          created_at?: string
          expert_id: string
          id?: string
          job_id: string
          refunded_at?: string | null
          released_at?: string | null
          status?: string
        }
        Update: {
          amount?: number
          client_id?: string
          created_at?: string
          expert_id?: string
          id?: string
          job_id?: string
          refunded_at?: string | null
          released_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "escrow_payments_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_applications: {
        Row: {
          admin_feedback: string | null
          email: string
          full_name: string
          id: string
          location_area: string
          location_lga: string
          location_state: string
          phone_number: string
          portfolio_link: string | null
          reviewed_at: string | null
          skill_category: string
          status: string | null
          submitted_at: string
          user_id: string
          work_samples_urls: string[] | null
          years_experience: number
        }
        ComputedFields: never
        Insert: {
          admin_feedback?: string | null
          email: string
          full_name: string
          id?: string
          location_area: string
          location_lga: string
          location_state: string
          phone_number: string
          portfolio_link?: string | null
          reviewed_at?: string | null
          skill_category: string
          status?: string | null
          submitted_at?: string
          user_id: string
          work_samples_urls?: string[] | null
          years_experience: number
        }
        Update: {
          admin_feedback?: string | null
          email?: string
          full_name?: string
          id?: string
          location_area?: string
          location_lga?: string
          location_state?: string
          phone_number?: string
          portfolio_link?: string | null
          reviewed_at?: string | null
          skill_category?: string
          status?: string | null
          submitted_at?: string
          user_id?: string
          work_samples_urls?: string[] | null
          years_experience?: number
        }
        Relationships: []
      }
      expert_classes: {
        Row: {
          actual_end: string | null
          actual_start: string | null
          category: string | null
          class_type: string
          created_at: string
          current_participants: number | null
          description: string | null
          duration_minutes: number | null
          expert_id: string
          expert_pass: string | null
          id: string
          is_free: boolean | null
          max_participants: number | null
          price: number | null
          recording_url: string | null
          room_code: string
          scheduled_end: string | null
          scheduled_start: string | null
          status: string
          thumbnail_url: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_end?: string | null
          actual_start?: string | null
          category?: string | null
          class_type?: string
          created_at?: string
          current_participants?: number | null
          description?: string | null
          duration_minutes?: number | null
          expert_id: string
          expert_pass?: string | null
          id?: string
          is_free?: boolean | null
          max_participants?: number | null
          price?: number | null
          recording_url?: string | null
          room_code: string
          scheduled_end?: string | null
          scheduled_start?: string | null
          status?: string
          thumbnail_url?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          actual_end?: string | null
          actual_start?: string | null
          category?: string | null
          class_type?: string
          created_at?: string
          current_participants?: number | null
          description?: string | null
          duration_minutes?: number | null
          expert_id?: string
          expert_pass?: string | null
          id?: string
          is_free?: boolean | null
          max_participants?: number | null
          price?: number | null
          recording_url?: string | null
          room_code?: string
          scheduled_end?: string | null
          scheduled_start?: string | null
          status?: string
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      expert_ratings: {
        Row: {
          comment: string | null
          created_at: string
          expert_id: string
          id: string
          rating: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          expert_id: string
          id?: string
          rating: number
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          expert_id?: string
          id?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_ratings_expert_id_fkey"
            columns: ["expert_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "expert_ratings_expert_id_fkey"
            columns: ["expert_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "expert_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "expert_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      expert_suggestions: {
        Row: {
          created_at: string | null
          expert_id: string
          id: string
          score: number | null
          suggestion_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expert_id: string
          id?: string
          score?: number | null
          suggestion_type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          expert_id?: string
          id?: string
          score?: number | null
          suggestion_type?: string
          user_id?: string
        }
        Relationships: []
      }
      expert_verification_payments: {
        Row: {
          amount: number
          completed_at: string | null
          created_at: string
          id: string
          payment_method: string | null
          status: string
          transaction_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          completed_at?: string | null
          created_at?: string
          id?: string
          payment_method?: string | null
          status?: string
          transaction_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          completed_at?: string | null
          created_at?: string
          id?: string
          payment_method?: string | null
          status?: string
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_verification_payments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      final_exam_questions: {
        Row: {
          created_at: string
          exam_id: string
          explanation: string | null
          id: string
          options: NonNullable<Json>
          order_index: number | null
          points: number | null
          question_text: string
          question_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exam_id: string
          explanation?: string | null
          id?: string
          options?: NonNullable<Json>
          order_index?: number | null
          points?: number | null
          question_text: string
          question_type?: string
        }
        Update: {
          created_at?: string
          exam_id?: string
          explanation?: string | null
          id?: string
          options?: NonNullable<Json>
          order_index?: number | null
          points?: number | null
          question_text?: string
          question_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "final_exam_questions_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "course_final_exams"
            referencedColumns: ["id"]
          },
        ]
      }
      fundraising_contributions: {
        Row: {
          amount: number
          contributor_id: string
          created_at: string | null
          fundraising_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          contributor_id: string
          created_at?: string | null
          fundraising_id: string
          id?: string
        }
        Update: {
          amount?: number
          contributor_id?: string
          created_at?: string | null
          fundraising_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fundraising_contributions_fundraising_id_fkey"
            columns: ["fundraising_id"]
            isOneToOne: false
            referencedRelation: "fundraisings"
            referencedColumns: ["id"]
          },
        ]
      }
      fundraising_updates: {
        Row: {
          content: string
          created_at: string | null
          fundraising_id: string
          id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string | null
          fundraising_id: string
          id?: string
          title: string
        }
        Update: {
          content?: string
          created_at?: string | null
          fundraising_id?: string
          id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "fundraising_updates_fundraising_id_fkey"
            columns: ["fundraising_id"]
            isOneToOne: false
            referencedRelation: "fundraisings"
            referencedColumns: ["id"]
          },
        ]
      }
      fundraisings: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          backer_count: number | null
          beneficiary_name: string | null
          beneficiary_relationship: string | null
          category: string | null
          created_at: string | null
          deadline: string | null
          description: string
          detailed_story: string | null
          featured_image_url: string | null
          fund_usage_breakdown: Json | null
          funds_held_by_admin: boolean | null
          funds_release_requested: boolean | null
          funds_released_at: string | null
          goal_amount: number
          id: string
          is_demo: boolean | null
          is_verified: boolean | null
          location: string | null
          minimum_contribution: number | null
          raised_amount: number | null
          release_requested_at: string | null
          risks_challenges: string | null
          status: Database["public"]["Enums"]["fundraising_status"] | null
          supporting_documents: Json | null
          title: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          backer_count?: number | null
          beneficiary_name?: string | null
          beneficiary_relationship?: string | null
          category?: string | null
          created_at?: string | null
          deadline?: string | null
          description: string
          detailed_story?: string | null
          featured_image_url?: string | null
          fund_usage_breakdown?: Json | null
          funds_held_by_admin?: boolean | null
          funds_release_requested?: boolean | null
          funds_released_at?: string | null
          goal_amount: number
          id?: string
          is_demo?: boolean | null
          is_verified?: boolean | null
          location?: string | null
          minimum_contribution?: number | null
          raised_amount?: number | null
          release_requested_at?: string | null
          risks_challenges?: string | null
          status?: Database["public"]["Enums"]["fundraising_status"] | null
          supporting_documents?: Json | null
          title: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          backer_count?: number | null
          beneficiary_name?: string | null
          beneficiary_relationship?: string | null
          category?: string | null
          created_at?: string | null
          deadline?: string | null
          description?: string
          detailed_story?: string | null
          featured_image_url?: string | null
          fund_usage_breakdown?: Json | null
          funds_held_by_admin?: boolean | null
          funds_release_requested?: boolean | null
          funds_released_at?: string | null
          goal_amount?: number
          id?: string
          is_demo?: boolean | null
          is_verified?: boolean | null
          location?: string | null
          minimum_contribution?: number | null
          raised_amount?: number | null
          release_requested_at?: string | null
          risks_challenges?: string | null
          status?: Database["public"]["Enums"]["fundraising_status"] | null
          supporting_documents?: Json | null
          title?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fundraisings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fundraisings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      game_sessions: {
        Row: {
          completed_at: string | null
          created_at: string
          game_type: string
          id: string
          points_earned: number | null
          session_data: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          game_type: string
          id?: string
          points_earned?: number | null
          session_data?: Json | null
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          game_type?: string
          id?: string
          points_earned?: number | null
          session_data?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      geocode_cache: {
        Row: {
          cache_key: string
          created_at: string
          expires_at: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          expires_at: string
          payload: NonNullable<Json>
        }
        Update: {
          cache_key?: string
          created_at?: string
          expires_at?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      geocode_usage: {
        Row: {
          bucket_key: string
          bucket_start: string
          request_count: number
        }
        ComputedFields: never
        Insert: {
          bucket_key: string
          bucket_start: string
          request_count?: number
        }
        Update: {
          bucket_key?: string
          bucket_start?: string
          request_count?: number
        }
        Relationships: []
      }
      gig_faqs: {
        Row: {
          answer: string
          created_at: string
          display_order: number | null
          gig_id: string
          id: string
          question: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          display_order?: number | null
          gig_id: string
          id?: string
          question: string
        }
        Update: {
          answer?: string
          created_at?: string
          display_order?: number | null
          gig_id?: string
          id?: string
          question?: string
        }
        Relationships: [
          {
            foreignKeyName: "gig_faqs_gig_id_fkey"
            columns: ["gig_id"]
            isOneToOne: false
            referencedRelation: "jobs_services"
            referencedColumns: ["id"]
          },
        ]
      }
      gig_order_messages: {
        Row: {
          attachments: string[] | null
          created_at: string
          id: string
          message: string
          order_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          attachments?: string[] | null
          created_at?: string
          id?: string
          message: string
          order_id: string
          sender_id: string
        }
        Update: {
          attachments?: string[] | null
          created_at?: string
          id?: string
          message?: string
          order_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gig_order_messages_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gig_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gig_order_milestones: {
        Row: {
          amount: number
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          id: string
          order_id: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          order_id: string
          status?: string
          title: string
        }
        Update: {
          amount?: number
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          order_id?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "gig_order_milestones_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gig_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gig_orders: {
        Row: {
          amount: number
          buyer_id: string
          buyer_notes: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          created_at: string
          delivered_at: string | null
          delivery_deadline: string | null
          delivery_files: string[] | null
          description: string | null
          gig_id: string
          id: string
          max_revisions: number | null
          platform_fee: number | null
          revision_count: number | null
          seller_id: string
          seller_notes: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          buyer_id: string
          buyer_notes?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_deadline?: string | null
          delivery_files?: string[] | null
          description?: string | null
          gig_id: string
          id?: string
          max_revisions?: number | null
          platform_fee?: number | null
          revision_count?: number | null
          seller_id: string
          seller_notes?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          amount?: number
          buyer_id?: string
          buyer_notes?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_deadline?: string | null
          delivery_files?: string[] | null
          description?: string | null
          gig_id?: string
          id?: string
          max_revisions?: number | null
          platform_fee?: number | null
          revision_count?: number | null
          seller_id?: string
          seller_notes?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gig_orders_gig_id_fkey"
            columns: ["gig_id"]
            isOneToOne: false
            referencedRelation: "jobs_services"
            referencedColumns: ["id"]
          },
        ]
      }
      gig_reviews: {
        Row: {
          comment: string | null
          created_at: string
          gig_id: string
          id: string
          rating: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          gig_id: string
          id?: string
          rating: number
          updated_at?: string
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          gig_id?: string
          id?: string
          rating?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gig_reviews_gig_id_fkey"
            columns: ["gig_id"]
            isOneToOne: false
            referencedRelation: "jobs_services"
            referencedColumns: ["id"]
          },
        ]
      }
      gig_spam_flags: {
        Row: {
          action: string | null
          created_at: string
          gig_id: string
          id: string
          reasons: string[]
          reviewed: boolean
          reviewed_at: string | null
          reviewed_by: string | null
          severity: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          created_at?: string
          gig_id: string
          id?: string
          reasons?: string[]
          reviewed?: boolean
          reviewed_at?: string | null
          reviewed_by?: string | null
          severity?: string
          user_id: string
        }
        Update: {
          action?: string | null
          created_at?: string
          gig_id?: string
          id?: string
          reasons?: string[]
          reviewed?: boolean
          reviewed_at?: string | null
          reviewed_by?: string | null
          severity?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gig_spam_flags_gig_id_fkey"
            columns: ["gig_id"]
            isOneToOne: false
            referencedRelation: "jobs_services"
            referencedColumns: ["id"]
          },
        ]
      }
      gig_testimonials: {
        Row: {
          created_at: string
          gig_id: string
          id: string
          is_verified: boolean | null
          project_date: string | null
          project_type: string | null
          rating: number
          testimonial: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gig_id: string
          id?: string
          is_verified?: boolean | null
          project_date?: string | null
          project_type?: string | null
          rating: number
          testimonial: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          gig_id?: string
          id?: string
          is_verified?: boolean | null
          project_date?: string | null
          project_type?: string | null
          rating?: number
          testimonial?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gig_testimonials_gig_id_fkey"
            columns: ["gig_id"]
            isOneToOne: false
            referencedRelation: "jobs_services"
            referencedColumns: ["id"]
          },
        ]
      }
      group_events: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          event_date: string
          group_id: string
          id: string
          is_active: boolean | null
          location: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          event_date: string
          group_id: string
          id?: string
          is_active?: boolean | null
          location?: string | null
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          event_date?: string
          group_id?: string
          id?: string
          is_active?: boolean | null
          location?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_events_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          group_id: string
          id: string
          is_active: boolean
          joined_at: string
          role: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          is_active?: boolean
          joined_at?: string
          role?: string | null
          user_id: string
        }
        Update: {
          group_id?: string
          id?: string
          is_active?: boolean
          joined_at?: string
          role?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_message_reactions: {
        Row: {
          created_at: string
          id: string
          message_id: string
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          reaction_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "group_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      group_messages: {
        Row: {
          content: string
          created_at: string
          deleted_at: string | null
          group_id: string
          id: string
          is_pinned: boolean | null
          media_type: string | null
          media_url: string | null
          mentions: string[] | null
          message_type: string | null
          metadata: Json | null
          reply_to_id: string | null
          sender_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          deleted_at?: string | null
          group_id: string
          id?: string
          is_pinned?: boolean | null
          media_type?: string | null
          media_url?: string | null
          mentions?: string[] | null
          message_type?: string | null
          metadata?: Json | null
          reply_to_id?: string | null
          sender_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          deleted_at?: string | null
          group_id?: string
          id?: string
          is_pinned?: boolean | null
          media_type?: string | null
          media_url?: string | null
          mentions?: string[] | null
          message_type?: string | null
          metadata?: Json | null
          reply_to_id?: string | null
          sender_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "group_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      group_poll_votes: {
        Row: {
          created_at: string
          id: string
          poll_id: string
          selected_option: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          poll_id: string
          selected_option: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          poll_id?: string
          selected_option?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "group_polls"
            referencedColumns: ["id"]
          },
        ]
      }
      group_polls: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string | null
          group_id: string
          id: string
          is_active: boolean | null
          options: NonNullable<Json>
          question: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string | null
          group_id: string
          id?: string
          is_active?: boolean | null
          options: NonNullable<Json>
          question: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          group_id?: string
          id?: string
          is_active?: boolean | null
          options?: NonNullable<Json>
          question?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_polls_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_suggestions: {
        Row: {
          created_at: string | null
          group_id: string
          id: string
          score: number | null
          suggestion_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          group_id: string
          id?: string
          score?: number | null
          suggestion_type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          group_id?: string
          id?: string
          score?: number | null
          suggestion_type?: string
          user_id?: string
        }
        Relationships: []
      }
      groups: {
        Row: {
          area: string
          category: Database["public"]["Enums"]["group_category"]
          created_at: string
          description: string | null
          group_lead_id: string
          id: string
          is_active: boolean
          lga_name: string
          member_count: number | null
          name: string
          state_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area: string
          category: Database["public"]["Enums"]["group_category"]
          created_at?: string
          description?: string | null
          group_lead_id: string
          id?: string
          is_active?: boolean
          lga_name: string
          member_count?: number | null
          name: string
          state_name: string
          updated_at?: string
        }
        Update: {
          area?: string
          category?: Database["public"]["Enums"]["group_category"]
          created_at?: string
          description?: string | null
          group_lead_id?: string
          id?: string
          is_active?: boolean
          lga_name?: string
          member_count?: number | null
          name?: string
          state_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      hire_contract_events: {
        Row: {
          actor_id: string | null
          contract_id: string
          created_at: string
          event_type: string
          id: string
          payload: Json | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          contract_id: string
          created_at?: string
          event_type: string
          id?: string
          payload?: Json | null
        }
        Update: {
          actor_id?: string | null
          contract_id?: string
          created_at?: string
          event_type?: string
          id?: string
          payload?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "hire_contract_events_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "hire_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      hire_contracts: {
        Row: {
          cancellation_reason: string | null
          cancelled_at: string | null
          client_id: string
          client_signature: string | null
          client_signed_at: string | null
          completed_at: string | null
          contract_type: string
          created_at: string
          deadline: string | null
          deposit_amount: number
          escrow_held: number
          expert_id: string
          expert_signature: string | null
          expert_signed_at: string | null
          hourly_rate: number | null
          id: string
          in_person_client_confirmed_at: string | null
          in_person_expert_confirmed_at: string | null
          job_application_id: string | null
          job_post_id: string | null
          pdf_url: string | null
          platform_fee: number
          scope: string
          status: string
          title: string
          total_amount: number
          updated_at: string
          weekly_cap_hours: number | null
        }
        ComputedFields: never
        Insert: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          client_id: string
          client_signature?: string | null
          client_signed_at?: string | null
          completed_at?: string | null
          contract_type: string
          created_at?: string
          deadline?: string | null
          deposit_amount?: number
          escrow_held?: number
          expert_id: string
          expert_signature?: string | null
          expert_signed_at?: string | null
          hourly_rate?: number | null
          id?: string
          in_person_client_confirmed_at?: string | null
          in_person_expert_confirmed_at?: string | null
          job_application_id?: string | null
          job_post_id?: string | null
          pdf_url?: string | null
          platform_fee?: number
          scope: string
          status?: string
          title: string
          total_amount?: number
          updated_at?: string
          weekly_cap_hours?: number | null
        }
        Update: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          client_id?: string
          client_signature?: string | null
          client_signed_at?: string | null
          completed_at?: string | null
          contract_type?: string
          created_at?: string
          deadline?: string | null
          deposit_amount?: number
          escrow_held?: number
          expert_id?: string
          expert_signature?: string | null
          expert_signed_at?: string | null
          hourly_rate?: number | null
          id?: string
          in_person_client_confirmed_at?: string | null
          in_person_expert_confirmed_at?: string | null
          job_application_id?: string | null
          job_post_id?: string | null
          pdf_url?: string | null
          platform_fee?: number
          scope?: string
          status?: string
          title?: string
          total_amount?: number
          updated_at?: string
          weekly_cap_hours?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hire_contracts_job_application_id_fkey"
            columns: ["job_application_id"]
            isOneToOne: false
            referencedRelation: "job_post_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hire_contracts_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      identity_document_submissions: {
        Row: {
          back_path: string | null
          challenge_code: string
          challenge_expires_at: string
          challenge_order: string[]
          consent_at: string | null
          created_at: string
          doc_type: string
          files_deleted_at: string | null
          frame_paths: string[] | null
          front_path: string | null
          holding_path: string | null
          id: string
          purge_after: string | null
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          back_path?: string | null
          challenge_code: string
          challenge_expires_at: string
          challenge_order: string[]
          consent_at?: string | null
          created_at?: string
          doc_type: string
          files_deleted_at?: string | null
          frame_paths?: string[] | null
          front_path?: string | null
          holding_path?: string | null
          id?: string
          purge_after?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string | null
          user_id: string
        }
        Update: {
          back_path?: string | null
          challenge_code?: string
          challenge_expires_at?: string
          challenge_order?: string[]
          consent_at?: string | null
          created_at?: string
          doc_type?: string
          files_deleted_at?: string | null
          frame_paths?: string[] | null
          front_path?: string | null
          holding_path?: string | null
          id?: string
          purge_after?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      identity_verifications: {
        Row: {
          ai_risk_factors: Json | null
          ai_risk_score: number | null
          api_report_id: string | null
          created_at: string
          expires_at: string | null
          face_match_passed: boolean | null
          face_match_score: number | null
          id: string
          id_number_hash: string | null
          id_number_last4: string | null
          rejection_reason: string | null
          status: string
          updated_at: string
          user_id: string
          verification_photo_url: string | null
          verification_type: string
          verified_at: string | null
          verified_dob: string | null
          verified_first_name: string | null
          verified_gender: string | null
          verified_last_name: string | null
          verified_middle_name: string | null
          verified_state: string | null
        }
        ComputedFields: never
        Insert: {
          ai_risk_factors?: Json | null
          ai_risk_score?: number | null
          api_report_id?: string | null
          created_at?: string
          expires_at?: string | null
          face_match_passed?: boolean | null
          face_match_score?: number | null
          id?: string
          id_number_hash?: string | null
          id_number_last4?: string | null
          rejection_reason?: string | null
          status?: string
          updated_at?: string
          user_id: string
          verification_photo_url?: string | null
          verification_type: string
          verified_at?: string | null
          verified_dob?: string | null
          verified_first_name?: string | null
          verified_gender?: string | null
          verified_last_name?: string | null
          verified_middle_name?: string | null
          verified_state?: string | null
        }
        Update: {
          ai_risk_factors?: Json | null
          ai_risk_score?: number | null
          api_report_id?: string | null
          created_at?: string
          expires_at?: string | null
          face_match_passed?: boolean | null
          face_match_score?: number | null
          id?: string
          id_number_hash?: string | null
          id_number_last4?: string | null
          rejection_reason?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          verification_photo_url?: string | null
          verification_type?: string
          verified_at?: string | null
          verified_dob?: string | null
          verified_first_name?: string | null
          verified_gender?: string | null
          verified_last_name?: string | null
          verified_middle_name?: string | null
          verified_state?: string | null
        }
        Relationships: []
      }
      ip_tracking: {
        Row: {
          action_type: string
          created_at: string
          flag_reason: string | null
          id: string
          ip_address: string
          is_flagged: boolean | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_type?: string
          created_at?: string
          flag_reason?: string | null
          id?: string
          ip_address: string
          is_flagged?: boolean | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action_type?: string
          created_at?: string
          flag_reason?: string | null
          id?: string
          ip_address?: string
          is_flagged?: boolean | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      ivorypay_webhook_events: {
        Row: {
          event: string
          id: string
          payload: NonNullable<Json>
          processed_at: string
          reference: string
          status: string
        }
        ComputedFields: never
        Insert: {
          event: string
          id?: string
          payload: NonNullable<Json>
          processed_at?: string
          reference: string
          status: string
        }
        Update: {
          event?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string
          reference?: string
          status?: string
        }
        Relationships: []
      }
      job_applications: {
        Row: {
          applicant_id: string
          cover_letter: string | null
          created_at: string
          id: string
          job_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          cover_letter?: string | null
          created_at?: string
          id?: string
          job_id: string
          status?: string
        }
        Update: {
          applicant_id?: string
          cover_letter?: string | null
          created_at?: string
          id?: string
          job_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_match_email_deliveries: {
        Row: {
          job_id: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          job_id: string
          sent_at?: string
          user_id: string
        }
        Update: {
          job_id?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_match_email_deliveries_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      job_match_email_runs: {
        Row: {
          last_sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_sent_at?: string
          user_id: string
        }
        Update: {
          last_sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      job_post_applications: {
        Row: {
          applicant_id: string
          availability_date: string | null
          cover_letter: string | null
          created_at: string
          expected_salary: number | null
          id: string
          job_post_id: string
          notifications_enabled: boolean | null
          portfolio_urls: string[] | null
          proposed_contract_type: string | null
          proposed_duration_days: number | null
          proposed_rate: number | null
          resume_url: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          availability_date?: string | null
          cover_letter?: string | null
          created_at?: string
          expected_salary?: number | null
          id?: string
          job_post_id: string
          notifications_enabled?: boolean | null
          portfolio_urls?: string[] | null
          proposed_contract_type?: string | null
          proposed_duration_days?: number | null
          proposed_rate?: number | null
          resume_url?: string | null
          status?: string | null
        }
        Update: {
          applicant_id?: string
          availability_date?: string | null
          cover_letter?: string | null
          created_at?: string
          expected_salary?: number | null
          id?: string
          job_post_id?: string
          notifications_enabled?: boolean | null
          portfolio_urls?: string[] | null
          proposed_contract_type?: string | null
          proposed_duration_days?: number | null
          proposed_rate?: number | null
          resume_url?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_post_applications_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      job_posts: {
        Row: {
          application_deadline: string | null
          application_instructions: string | null
          applications_count: number | null
          benefits: Json | null
          budget_max: number | null
          budget_min: number | null
          company_logo_url: string | null
          company_name: string | null
          company_size: string | null
          company_website: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          currency: string | null
          description: string
          experience_level: string | null
          external_id: string | null
          external_url: string | null
          featured: boolean | null
          id: string
          contract_type: string | null
          industry: string | null
          is_negotiable: boolean | null
          is_remote: boolean | null
          job_type: string | null
          location: string | null
          location_attribution: Json | null
          location_city: string | null
          location_country: string | null
          location_country_code: string | null
          location_latitude: number | null
          location_locality: string | null
          location_longitude: number | null
          location_region: string | null
          location_source: string | null
          moderated_at: string | null
          moderated_by: string | null
          moderation_note: string | null
          moderation_status: string
          qualifications: Json | null
          required_skills: string[] | null
          requirements: string | null
          responsibilities: string | null
          salary_currency: string | null
          salary_period: string | null
          source: string
          status: string | null
          title: string
          updated_at: string
          user_id: string
          views_count: number | null
          work_schedule: string | null
        }
        ComputedFields: never
        Insert: {
          application_deadline?: string | null
          application_instructions?: string | null
          applications_count?: number | null
          benefits?: Json | null
          budget_max?: number | null
          budget_min?: number | null
          company_logo_url?: string | null
          company_name?: string | null
          company_size?: string | null
          company_website?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string | null
          description: string
          experience_level?: string | null
          external_id?: string | null
          external_url?: string | null
          featured?: boolean | null
          id?: string
          contract_type?: string | null
          industry?: string | null
          is_negotiable?: boolean | null
          is_remote?: boolean | null
          job_type?: string | null
          location?: string | null
          location_attribution?: Json | null
          location_city?: string | null
          location_country?: string | null
          location_country_code?: string | null
          location_latitude?: number | null
          location_locality?: string | null
          location_longitude?: number | null
          location_region?: string | null
          location_source?: string | null
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_note?: string | null
          moderation_status?: string
          qualifications?: Json | null
          required_skills?: string[] | null
          requirements?: string | null
          responsibilities?: string | null
          salary_currency?: string | null
          salary_period?: string | null
          source?: string
          status?: string | null
          title: string
          updated_at?: string
          user_id: string
          views_count?: number | null
          work_schedule?: string | null
        }
        Update: {
          application_deadline?: string | null
          application_instructions?: string | null
          applications_count?: number | null
          benefits?: Json | null
          budget_max?: number | null
          budget_min?: number | null
          company_logo_url?: string | null
          company_name?: string | null
          company_size?: string | null
          company_website?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string | null
          description?: string
          experience_level?: string | null
          external_id?: string | null
          external_url?: string | null
          featured?: boolean | null
          id?: string
          industry?: string | null
          is_negotiable?: boolean | null
          is_remote?: boolean | null
          job_type?: string | null
          location?: string | null
          location_attribution?: Json | null
          location_city?: string | null
          location_country?: string | null
          location_country_code?: string | null
          location_latitude?: number | null
          location_locality?: string | null
          location_longitude?: number | null
          location_region?: string | null
          location_source?: string | null
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_note?: string | null
          moderation_status?: string
          qualifications?: Json | null
          required_skills?: string[] | null
          requirements?: string | null
          responsibilities?: string | null
          salary_currency?: string | null
          salary_period?: string | null
          source?: string
          status?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          views_count?: number | null
          work_schedule?: string | null
        }
        Relationships: []
      }
      job_suggestions: {
        Row: {
          created_at: string | null
          expert_id: string
          id: string
          job_id: string
          score: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expert_id: string
          id?: string
          job_id: string
          score?: number | null
        }
        Update: {
          created_at?: string | null
          expert_id?: string
          id?: string
          job_id?: string
          score?: number | null
        }
        Relationships: []
      }
      jobs: {
        Row: {
          budget_max: number | null
          budget_min: number | null
          created_at: string
          description: string
          id: string
          job_type: string | null
          location: string | null
          required_skills: string[] | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          budget_max?: number | null
          budget_min?: number | null
          created_at?: string
          description: string
          id?: string
          job_type?: string | null
          location?: string | null
          required_skills?: string[] | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          budget_max?: number | null
          budget_min?: number | null
          created_at?: string
          description?: string
          id?: string
          job_type?: string | null
          location?: string | null
          required_skills?: string[] | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      jobs_services: {
        Row: {
          applications_count: number | null
          average_rating: number | null
          boost_amount: number | null
          boosted_at: string | null
          category: string
          created_at: string
          delivery_days: number | null
          description: string
          id: string
          location: string | null
          location_attribution: Json | null
          location_city: string | null
          location_country: string | null
          location_country_code: string | null
          location_latitude: number | null
          location_locality: string | null
          location_longitude: number | null
          location_region: string | null
          location_source: string | null
          order_queue: number | null
          packages: Json | null
          photo_urls: string[] | null
          price: number
          response_time: string | null
          review_count: number | null
          status: string | null
          title: string
          updated_at: string
          user_id: string
          work_mode: string
        }
        ComputedFields: never
        Insert: {
          applications_count?: number | null
          average_rating?: number | null
          boost_amount?: number | null
          boosted_at?: string | null
          category: string
          created_at?: string
          delivery_days?: number | null
          description: string
          id?: string
          location?: string | null
          location_attribution?: Json | null
          location_city?: string | null
          location_country?: string | null
          location_country_code?: string | null
          location_latitude?: number | null
          location_locality?: string | null
          location_longitude?: number | null
          location_region?: string | null
          location_source?: string | null
          order_queue?: number | null
          packages?: Json | null
          photo_urls?: string[] | null
          price: number
          response_time?: string | null
          review_count?: number | null
          status?: string | null
          title: string
          updated_at?: string
          user_id: string
          work_mode?: string
        }
        Update: {
          applications_count?: number | null
          average_rating?: number | null
          boost_amount?: number | null
          boosted_at?: string | null
          category?: string
          created_at?: string
          delivery_days?: number | null
          description?: string
          id?: string
          location?: string | null
          location_attribution?: Json | null
          location_city?: string | null
          location_country?: string | null
          location_country_code?: string | null
          location_latitude?: number | null
          location_locality?: string | null
          location_longitude?: number | null
          location_region?: string | null
          location_source?: string | null
          order_queue?: number | null
          packages?: Json | null
          photo_urls?: string[] | null
          price?: number
          response_time?: string | null
          review_count?: number | null
          status?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          work_mode?: string
        }
        Relationships: []
      }
      learning_certificates: {
        Row: {
          certificate_id: string
          course_id: string
          final_exam_score: number | null
          id: string
          issued_at: string
          last_verified_at: string | null
          learner_name: string
          practical_task_approved: boolean | null
          quiz_scores: Json | null
          skill_level: string
          skill_name: string
          user_id: string
          verified_count: number | null
        }
        ComputedFields: never
        Insert: {
          certificate_id: string
          course_id: string
          final_exam_score?: number | null
          id?: string
          issued_at?: string
          last_verified_at?: string | null
          learner_name: string
          practical_task_approved?: boolean | null
          quiz_scores?: Json | null
          skill_level: string
          skill_name: string
          user_id: string
          verified_count?: number | null
        }
        Update: {
          certificate_id?: string
          course_id?: string
          final_exam_score?: number | null
          id?: string
          issued_at?: string
          last_verified_at?: string | null
          learner_name?: string
          practical_task_approved?: boolean | null
          quiz_scores?: Json | null
          skill_level?: string
          skill_name?: string
          user_id?: string
          verified_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_certificates_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      login_history: {
        Row: {
          browser: string | null
          city: string | null
          country: string | null
          created_at: string
          device_fingerprint: string | null
          device_type: string | null
          id: string
          ip_address: string | null
          login_method: string | null
          os: string | null
          success: boolean | null
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_fingerprint?: string | null
          device_type?: string | null
          id?: string
          ip_address?: string | null
          login_method?: string | null
          os?: string | null
          success?: boolean | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_fingerprint?: string | null
          device_type?: string | null
          id?: string
          ip_address?: string | null
          login_method?: string | null
          os?: string | null
          success?: boolean | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      manual_deposits: {
        Row: {
          admin_notes: string | null
          amount_approved: number | null
          amount_claimed: number
          created_at: string
          id: string
          proof_url: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          telegram_user_id: string | null
          telegram_username: string | null
          transaction_reference: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          amount_approved?: number | null
          amount_claimed: number
          created_at?: string
          id?: string
          proof_url?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          telegram_user_id?: string | null
          telegram_username?: string | null
          transaction_reference?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          amount_approved?: number | null
          amount_claimed?: number
          created_at?: string
          id?: string
          proof_url?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          telegram_user_id?: string | null
          telegram_username?: string | null
          transaction_reference?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      message_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          chat_id: string
          content: string
          created_at: string
          id: string
          media_type: string | null
          media_url: string | null
          read_at: string | null
          reply_to_content: string | null
          reply_to_id: string | null
          reply_to_sender: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          content: string
          created_at?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          read_at?: string | null
          reply_to_content?: string | null
          reply_to_id?: string | null
          reply_to_sender?: string | null
          sender_id: string
        }
        Update: {
          chat_id?: string
          content?: string
          created_at?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          read_at?: string | null
          reply_to_content?: string | null
          reply_to_id?: string | null
          reply_to_sender?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_recovery_attempts: {
        Row: {
          attempts: number
          user_id: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          user_id: string
          window_started_at?: string
        }
        Update: {
          attempts?: number
          user_id?: string
          window_started_at?: string
        }
        Relationships: []
      }
      mfa_recovery_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      mini_app_consents: {
        Row: {
          consented_at: string
          created_at: string
          id: string
          identity_access: boolean
          mini_app_id: string
          revoked_at: string | null
          transaction_access: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consented_at?: string
          created_at?: string
          id?: string
          identity_access?: boolean
          mini_app_id: string
          revoked_at?: string | null
          transaction_access?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          consented_at?: string
          created_at?: string
          id?: string
          identity_access?: boolean
          mini_app_id?: string
          revoked_at?: string | null
          transaction_access?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mini_app_consents_mini_app_id_fkey"
            columns: ["mini_app_id"]
            isOneToOne: false
            referencedRelation: "mini_apps"
            referencedColumns: ["id"]
          },
        ]
      }
      mini_app_transactions: {
        Row: {
          amount: number
          charge_type: string | null
          commission_amount: number | null
          created_at: string | null
          description: string | null
          developer_amount: number | null
          developer_credited: boolean | null
          id: string
          mini_app_id: string
          status: string | null
          tx_ref: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          charge_type?: string | null
          commission_amount?: number | null
          created_at?: string | null
          description?: string | null
          developer_amount?: number | null
          developer_credited?: boolean | null
          id?: string
          mini_app_id: string
          status?: string | null
          tx_ref?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          charge_type?: string | null
          commission_amount?: number | null
          created_at?: string | null
          description?: string | null
          developer_amount?: number | null
          developer_credited?: boolean | null
          id?: string
          mini_app_id?: string
          status?: string | null
          tx_ref?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mini_app_transactions_mini_app_id_fkey"
            columns: ["mini_app_id"]
            isOneToOne: false
            referencedRelation: "mini_apps"
            referencedColumns: ["id"]
          },
        ]
      }
      mini_apps: {
        Row: {
          admin_notes: string | null
          app_description: string
          app_icon_url: string | null
          app_name: string
          app_url: string
          approved_at: string | null
          approved_by: string | null
          category: string | null
          commission_rate: number | null
          created_at: string | null
          developer_id: string
          id: string
          install_count: number | null
          internal_action: string | null
          is_featured: boolean | null
          is_internal: boolean | null
          rating: number | null
          review_count: number | null
          sdk_app_id: string | null
          status: string | null
          support_email: string | null
          support_phone: string | null
          total_earnings: number | null
          updated_at: string | null
          webhook_secret: string | null
          webhook_url: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          app_description: string
          app_icon_url?: string | null
          app_name: string
          app_url: string
          approved_at?: string | null
          approved_by?: string | null
          category?: string | null
          commission_rate?: number | null
          created_at?: string | null
          developer_id: string
          id?: string
          install_count?: number | null
          internal_action?: string | null
          is_featured?: boolean | null
          is_internal?: boolean | null
          rating?: number | null
          review_count?: number | null
          sdk_app_id?: string | null
          status?: string | null
          support_email?: string | null
          support_phone?: string | null
          total_earnings?: number | null
          updated_at?: string | null
          webhook_secret?: string | null
          webhook_url?: string | null
        }
        Update: {
          admin_notes?: string | null
          app_description?: string
          app_icon_url?: string | null
          app_name?: string
          app_url?: string
          approved_at?: string | null
          approved_by?: string | null
          category?: string | null
          commission_rate?: number | null
          created_at?: string | null
          developer_id?: string
          id?: string
          install_count?: number | null
          internal_action?: string | null
          is_featured?: boolean | null
          is_internal?: boolean | null
          rating?: number | null
          review_count?: number | null
          sdk_app_id?: string | null
          status?: string | null
          support_email?: string | null
          support_phone?: string | null
          total_earnings?: number | null
          updated_at?: string | null
          webhook_secret?: string | null
          webhook_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mini_apps_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "mini_apps_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      miniapp_charges: {
        Row: {
          created_at: string
          error: string | null
          exchange_rate: number
          id: string
          mini_app_id: string
          nc_amount: number
          ngn_amount: number
          request_id: string
          status: string
          to_address: string
          tx_hash: string | null
          updated_at: string
          usdt_amount: number
          user_id: string
          webhook_attempts: number
          webhook_delivered: boolean
          webhook_last_error: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          exchange_rate: number
          id?: string
          mini_app_id: string
          nc_amount: number
          ngn_amount: number
          request_id: string
          status?: string
          to_address: string
          tx_hash?: string | null
          updated_at?: string
          usdt_amount: number
          user_id: string
          webhook_attempts?: number
          webhook_delivered?: boolean
          webhook_last_error?: string | null
        }
        Update: {
          created_at?: string
          error?: string | null
          exchange_rate?: number
          id?: string
          mini_app_id?: string
          nc_amount?: number
          ngn_amount?: number
          request_id?: string
          status?: string
          to_address?: string
          tx_hash?: string | null
          updated_at?: string
          usdt_amount?: number
          user_id?: string
          webhook_attempts?: number
          webhook_delivered?: boolean
          webhook_last_error?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "miniapp_charges_mini_app_id_fkey"
            columns: ["mini_app_id"]
            isOneToOne: false
            referencedRelation: "mini_apps"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          category_preferences: NonNullable<Json>
          email_enabled: boolean
          in_app_enabled: boolean
          marketing_updates_enabled: boolean
          push_enabled: boolean
          sms_enabled: boolean
          telegram_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_preferences?: NonNullable<Json>
          email_enabled?: boolean
          in_app_enabled?: boolean
          marketing_updates_enabled?: boolean
          push_enabled?: boolean
          sms_enabled?: boolean
          telegram_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          category_preferences?: NonNullable<Json>
          email_enabled?: boolean
          in_app_enabled?: boolean
          marketing_updates_enabled?: boolean
          push_enabled?: boolean
          sms_enabled?: boolean
          telegram_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          message: string
          metadata: Json | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          metadata?: Json | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          metadata?: Json | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      partner_payout_logs: {
        Row: {
          amount: number
          commission_amount: number
          created_at: string
          deal_type: string
          gig_id: string | null
          gross_amount: number
          id: string
          notes: string | null
          partner_id: string
          platform_fee_amount: number
          reference_id: string | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          commission_amount?: number
          created_at?: string
          deal_type: string
          gig_id?: string | null
          gross_amount?: number
          id?: string
          notes?: string | null
          partner_id: string
          platform_fee_amount?: number
          reference_id?: string | null
          type?: string | null
        }
        Update: {
          amount?: number
          commission_amount?: number
          created_at?: string
          deal_type?: string
          gig_id?: string | null
          gross_amount?: number
          id?: string
          notes?: string | null
          partner_id?: string
          platform_fee_amount?: number
          reference_id?: string | null
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_payout_logs_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_portal_attempts: {
        Row: {
          attempted_at: string
          id: number
          slug: string
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          id?: never
          slug: string
        }
        Update: {
          attempted_at?: string
          id?: never
          slug?: string
        }
        Relationships: []
      }
      partners: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          partner_cut_pct: number
          password_hash: string
          payout_info: NonNullable<Json>
          plain_display_pin: string | null
          platform_fee_pct: number
          slug: string
          total_earned: number
          total_paid_out: number
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          partner_cut_pct?: number
          password_hash: string
          payout_info?: NonNullable<Json>
          plain_display_pin?: string | null
          platform_fee_pct?: number
          slug: string
          total_earned?: number
          total_paid_out?: number
          website_url?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          partner_cut_pct?: number
          password_hash?: string
          payout_info?: NonNullable<Json>
          plain_display_pin?: string | null
          platform_fee_pct?: number
          slug?: string
          total_earned?: number
          total_paid_out?: number
          website_url?: string | null
        }
        Relationships: []
      }
      payment_requests: {
        Row: {
          amount: number | null
          created_at: string
          creator_user_id: string
          expires_at: string | null
          id: string
          note: string | null
          paid_amount: number | null
          paid_at: string | null
          paid_by_user_id: string | null
          short_code: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          creator_user_id: string
          expires_at?: string | null
          id?: string
          note?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          paid_by_user_id?: string | null
          short_code: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          creator_user_id?: string
          expires_at?: string | null
          id?: string
          note?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          paid_by_user_id?: string | null
          short_code?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      payouts: {
        Row: {
          admin_notes: string | null
          amount: number
          approved_at: string | null
          approved_by: string | null
          bank_details: Json | null
          created_at: string
          id: string
          method: string
          provider_reference: string | null
          request_key: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          bank_details?: Json | null
          created_at?: string
          id?: string
          method?: string
          provider_reference?: string | null
          request_key?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          bank_details?: Json | null
          created_at?: string
          id?: string
          method?: string
          provider_reference?: string | null
          request_key?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      phone_verification_codes: {
        Row: {
          attempts: number
          code: string
          created_at: string
          expires_at: string
          id: string
          phone_number: string
          user_id: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code: string
          created_at?: string
          expires_at: string
          id?: string
          phone_number: string
          user_id: string
          verified?: boolean
        }
        Update: {
          attempts?: number
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          phone_number?: string
          user_id?: string
          verified?: boolean
        }
        Relationships: []
      }
      physical_work_safety_sessions: {
        Row: {
          artisan_confirmed_at: string | null
          artisan_id: string
          artisan_last_checkin_at: string | null
          artisan_lat: number | null
          artisan_lng: number | null
          artisan_location_accuracy_m: number | null
          artisan_location_captured_at: string | null
          artisan_location_updated_at: string | null
          artisan_next_checkin_at: string | null
          artisan_sharing_enabled: boolean
          artisan_work_completed_at: string | null
          client_confirmed_at: string | null
          client_id: string
          client_last_checkin_at: string | null
          client_lat: number | null
          client_lng: number | null
          client_location_accuracy_m: number | null
          client_location_captured_at: string | null
          client_location_updated_at: string | null
          client_next_checkin_at: string | null
          client_sharing_enabled: boolean
          client_work_completed_at: string | null
          created_at: string
          id: string
          meeting_lat: number | null
          meeting_lng: number | null
          meeting_point: string | null
          meeting_set_by: string | null
          source_id: string
          source_type: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          artisan_confirmed_at?: string | null
          artisan_id: string
          artisan_last_checkin_at?: string | null
          artisan_lat?: number | null
          artisan_lng?: number | null
          artisan_location_accuracy_m?: number | null
          artisan_location_captured_at?: string | null
          artisan_location_updated_at?: string | null
          artisan_next_checkin_at?: string | null
          artisan_sharing_enabled?: boolean
          artisan_work_completed_at?: string | null
          client_confirmed_at?: string | null
          client_id: string
          client_last_checkin_at?: string | null
          client_lat?: number | null
          client_lng?: number | null
          client_location_accuracy_m?: number | null
          client_location_captured_at?: string | null
          client_location_updated_at?: string | null
          client_next_checkin_at?: string | null
          client_sharing_enabled?: boolean
          client_work_completed_at?: string | null
          created_at?: string
          id?: string
          meeting_lat?: number | null
          meeting_lng?: number | null
          meeting_point?: string | null
          meeting_set_by?: string | null
          source_id: string
          source_type: string
          status?: string
          updated_at?: string
        }
        Update: {
          artisan_confirmed_at?: string | null
          artisan_id?: string
          artisan_last_checkin_at?: string | null
          artisan_lat?: number | null
          artisan_lng?: number | null
          artisan_location_accuracy_m?: number | null
          artisan_location_captured_at?: string | null
          artisan_location_updated_at?: string | null
          artisan_next_checkin_at?: string | null
          artisan_sharing_enabled?: boolean
          artisan_work_completed_at?: string | null
          client_confirmed_at?: string | null
          client_id?: string
          client_last_checkin_at?: string | null
          client_lat?: number | null
          client_lng?: number | null
          client_location_accuracy_m?: number | null
          client_location_captured_at?: string | null
          client_location_updated_at?: string | null
          client_next_checkin_at?: string | null
          client_sharing_enabled?: boolean
          client_work_completed_at?: string | null
          created_at?: string
          id?: string
          meeting_lat?: number | null
          meeting_lng?: number | null
          meeting_point?: string | null
          meeting_set_by?: string | null
          source_id?: string
          source_type?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      physical_work_trusted_contacts: {
        Row: {
          contact_name: string
          contact_phone: string
          created_at: string
          id: string
          relationship: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_name: string
          contact_phone: string
          created_at?: string
          id?: string
          relationship?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          contact_name?: string
          contact_phone?: string
          created_at?: string
          id?: string
          relationship?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_ratings: {
        Row: {
          created_at: string
          id: string
          is_featured: boolean | null
          rating: number
          review: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_featured?: boolean | null
          rating: number
          review?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_featured?: boolean | null
          rating?: number
          review?: string | null
          user_id?: string
        }
        Relationships: []
      }
      platform_revenue: {
        Row: {
          amount: number
          created_at: string
          id: string
          metadata: NonNullable<Json>
          payer_id: string | null
          reference_id: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          payer_id?: string | null
          reference_id?: string | null
          source: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          payer_id?: string | null
          reference_id?: string | null
          source?: string
        }
        Relationships: []
      }
      portfolio_items: {
        Row: {
          created_at: string
          description: string | null
          id: string
          media_url: string | null
          project_url: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          media_url?: string | null
          project_url?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          media_url?: string | null
          project_url?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          content: string
          created_at: string
          highlighted: boolean | null
          id: string
          parent_comment_id: string | null
          post_id: string
          updated_at: string
          user_id: string
          views_count: number | null
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          highlighted?: boolean | null
          id?: string
          parent_comment_id?: string | null
          post_id: string
          updated_at?: string
          user_id: string
          views_count?: number | null
        }
        Update: {
          content?: string
          created_at?: string
          highlighted?: boolean | null
          id?: string
          parent_comment_id?: string | null
          post_id?: string
          updated_at?: string
          user_id?: string
          views_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_reactions: {
        Row: {
          created_at: string
          id: string
          post_id: string
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          reaction_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_reports: {
        Row: {
          created_at: string
          id: string
          post_id: string
          reason: string
          reported_by: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          reason: string
          reported_by: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          reason?: string
          reported_by?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_views: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_views_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          boost_amount: number | null
          boosted_at: string | null
          comments_count: number
          content: string
          content_type: string
          created_at: string
          id: string
          likes_count: number
          media_urls: string[] | null
          metadata: Json | null
          shares_count: number
          status: string
          title: string | null
          updated_at: string
          user_id: string
          views_count: number
          visibility: string | null
        }
        ComputedFields: never
        Insert: {
          boost_amount?: number | null
          boosted_at?: string | null
          comments_count?: number
          content: string
          content_type?: string
          created_at?: string
          id?: string
          likes_count?: number
          media_urls?: string[] | null
          metadata?: Json | null
          shares_count?: number
          status?: string
          title?: string | null
          updated_at?: string
          user_id: string
          views_count?: number
          visibility?: string | null
        }
        Update: {
          boost_amount?: number | null
          boosted_at?: string | null
          comments_count?: number
          content?: string
          content_type?: string
          created_at?: string
          id?: string
          likes_count?: number
          media_urls?: string[] | null
          metadata?: Json | null
          shares_count?: number
          status?: string
          title?: string | null
          updated_at?: string
          user_id?: string
          views_count?: number
          visibility?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      practical_task_submissions: {
        Row: {
          ai_feedback: string | null
          created_at: string
          file_url: string | null
          id: string
          manual_feedback: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string | null
          submission_content: string | null
          submission_type: string
          task_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_feedback?: string | null
          created_at?: string
          file_url?: string | null
          id?: string
          manual_feedback?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string | null
          submission_content?: string | null
          submission_type: string
          task_id: string
          user_id: string
        }
        Update: {
          ai_feedback?: string | null
          created_at?: string
          file_url?: string | null
          id?: string
          manual_feedback?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string | null
          submission_content?: string | null
          submission_type?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practical_task_submissions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "course_practical_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      predictor_bets: {
        Row: {
          created_at: string
          id: string
          question_id: string
          selected_option: number
          stake_amount: number
          status: string | null
          user_id: string
          winnings: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          question_id: string
          selected_option: number
          stake_amount: number
          status?: string | null
          user_id: string
          winnings?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          question_id?: string
          selected_option?: number
          stake_amount?: number
          status?: string | null
          user_id?: string
          winnings?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "predictor_bets_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "predictor_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "predictor_bets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "predictor_bets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      predictor_questions: {
        Row: {
          correct_option: number | null
          created_at: string
          description: string | null
          id: string
          options: NonNullable<Json>
          resolved_at: string | null
          stake_amount: number
          status: string | null
          title: string
          total_pool: number | null
        }
        ComputedFields: never
        Insert: {
          correct_option?: number | null
          created_at?: string
          description?: string | null
          id?: string
          options: NonNullable<Json>
          resolved_at?: string | null
          stake_amount?: number
          status?: string | null
          title: string
          total_pool?: number | null
        }
        Update: {
          correct_option?: number | null
          created_at?: string
          description?: string | null
          id?: string
          options?: NonNullable<Json>
          resolved_at?: string | null
          stake_amount?: number
          status?: string | null
          title?: string
          total_pool?: number | null
        }
        Relationships: []
      }
      pretium_transactions: {
        Row: {
          account_name: string | null
          account_number: string | null
          asset: string | null
          asset_amount: number | null
          bank_code: string | null
          chain: string | null
          created_at: string
          currency: string
          fiat_amount: number | null
          id: string
          is_released: boolean | null
          metadata: Json | null
          receipt_number: string | null
          recipient_address: string | null
          reference: string
          status: string
          transaction_code: string | null
          transaction_hash: string | null
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_number?: string | null
          asset?: string | null
          asset_amount?: number | null
          bank_code?: string | null
          chain?: string | null
          created_at?: string
          currency: string
          fiat_amount?: number | null
          id?: string
          is_released?: boolean | null
          metadata?: Json | null
          receipt_number?: string | null
          recipient_address?: string | null
          reference: string
          status?: string
          transaction_code?: string | null
          transaction_hash?: string | null
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          asset?: string | null
          asset_amount?: number | null
          bank_code?: string | null
          chain?: string | null
          created_at?: string
          currency?: string
          fiat_amount?: number | null
          id?: string
          is_released?: boolean | null
          metadata?: Json | null
          receipt_number?: string | null
          recipient_address?: string | null
          reference?: string
          status?: string
          transaction_code?: string | null
          transaction_hash?: string | null
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      product_downloads: {
        Row: {
          buyer_id: string
          created_at: string | null
          download_count: number | null
          id: string
          last_downloaded_at: string | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          created_at?: string | null
          download_count?: number | null
          id?: string
          last_downloaded_at?: string | null
          product_id: string
        }
        Update: {
          buyer_id?: string
          created_at?: string | null
          download_count?: number | null
          id?: string
          last_downloaded_at?: string | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_downloads_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "digital_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_reviews: {
        Row: {
          created_at: string | null
          helpful_count: number | null
          id: string
          is_verified_purchase: boolean | null
          product_id: string
          rating: number
          review_text: string | null
          reviewer_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          helpful_count?: number | null
          id?: string
          is_verified_purchase?: boolean | null
          product_id: string
          rating: number
          review_text?: string | null
          reviewer_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          helpful_count?: number | null
          id?: string
          is_verified_purchase?: boolean | null
          product_id?: string
          rating?: number
          review_text?: string | null
          reviewer_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "digital_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "product_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      profile_views: {
        Row: {
          created_at: string
          id: string
          profile_user_id: string
          viewed_at: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          profile_user_id: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_user_id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_type: string | null
          area: string | null
          average_rating: number | null
          avg_response_time_seconds: number | null
          balance_non_withdrawable: number | null
          balance_withdrawable: number
          bio: string | null
          biometric_enabled: boolean | null
          boost_expires_at: string | null
          business_name: string | null
          business_registration_number: string | null
          business_verified: boolean | null
          celo_wallet_address: string | null
          completed_jobs_count: number | null
          connections_count: number | null
          country_code: string | null
          created_at: string
          current_streak: number | null
          email_2fa_enabled: boolean | null
          email_confirmed: boolean | null
          email_digest_frequency: string | null
          email_notifications: boolean | null
          email_verification_sent_at: string | null
          email_verified: boolean | null
          expert_level: string
          expert_verified_at: string | null
          face_selfie_url: string | null
          face_verified: boolean | null
          face_verified_at: string | null
          facebook_url: string | null
          full_name: string | null
          google_meet_link: string | null
          has_rated_platform: boolean | null
          id: string
          identity_verified: boolean | null
          identity_verified_at: string | null
          intro_video_thumbnail: string | null
          intro_video_url: string | null
          is_boosted: boolean | null
          is_expert: boolean | null
          is_premium: boolean | null
          last_celo_balance: number | null
          last_cusd_balance: number | null
          last_login: string | null
          last_login_at: string | null
          last_signin_date: string | null
          last_usdt_balance: number | null
          lga_name: string | null
          login_count: number | null
          onboarding_completed: boolean | null
          open_to_work: boolean | null
          partner_id: string | null
          phone_country_code: string | null
          phone_number: string | null
          phone_verified: boolean | null
          portfolio_videos: Json | null
          preferred_currency: string | null
          premium_expires_at: string | null
          premium_subscribed_at: string | null
          profession: string | null
          profile_picture_url: string | null
          rating_count: number | null
          rating_skipped_at: string | null
          referral_code: string | null
          risk_score: number | null
          sms_job_alerts: boolean | null
          state_id: string | null
          state_name: string | null
          telegram_user_id: string | null
          telegram_username: string | null
          timezone: string | null
          total_earnings: number | null
          total_transactions: number | null
          totp_enabled: boolean | null
          updated_at: string
          user_id: string
          user_mode: string | null
          username: string | null
          verification_country: string | null
          verification_description: string | null
          verification_level: string | null
          verification_payment_status: string | null
          verification_reviewed_at: string | null
          verification_reviewed_by: string | null
          verification_status: string | null
          verification_submitted_at: string | null
          wallet_balance: number | null
          whatsapp_number: string | null
          public_profile_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          account_type?: string | null
          area?: string | null
          average_rating?: number | null
          avg_response_time_seconds?: number | null
          balance_non_withdrawable?: number | null
          balance_withdrawable?: number
          bio?: string | null
          biometric_enabled?: boolean | null
          boost_expires_at?: string | null
          business_name?: string | null
          business_registration_number?: string | null
          business_verified?: boolean | null
          celo_wallet_address?: string | null
          completed_jobs_count?: number | null
          connections_count?: number | null
          country_code?: string | null
          created_at?: string
          current_streak?: number | null
          email_2fa_enabled?: boolean | null
          email_confirmed?: boolean | null
          email_digest_frequency?: string | null
          email_notifications?: boolean | null
          email_verification_sent_at?: string | null
          email_verified?: boolean | null
          expert_level?: string
          expert_verified_at?: string | null
          face_selfie_url?: string | null
          face_verified?: boolean | null
          face_verified_at?: string | null
          facebook_url?: string | null
          full_name?: string | null
          google_meet_link?: string | null
          has_rated_platform?: boolean | null
          id?: string
          identity_verified?: boolean | null
          identity_verified_at?: string | null
          intro_video_thumbnail?: string | null
          intro_video_url?: string | null
          is_boosted?: boolean | null
          is_expert?: boolean | null
          is_premium?: boolean | null
          last_celo_balance?: number | null
          last_cusd_balance?: number | null
          last_login?: string | null
          last_login_at?: string | null
          last_signin_date?: string | null
          last_usdt_balance?: number | null
          lga_name?: string | null
          login_count?: number | null
          onboarding_completed?: boolean | null
          open_to_work?: boolean | null
          partner_id?: string | null
          phone_country_code?: string | null
          phone_number?: string | null
          phone_verified?: boolean | null
          portfolio_videos?: Json | null
          preferred_currency?: string | null
          premium_expires_at?: string | null
          premium_subscribed_at?: string | null
          profession?: string | null
          profile_picture_url?: string | null
          rating_count?: number | null
          rating_skipped_at?: string | null
          referral_code?: string | null
          risk_score?: number | null
          sms_job_alerts?: boolean | null
          state_id?: string | null
          state_name?: string | null
          telegram_user_id?: string | null
          telegram_username?: string | null
          timezone?: string | null
          total_earnings?: number | null
          total_transactions?: number | null
          totp_enabled?: boolean | null
          updated_at?: string
          user_id: string
          user_mode?: string | null
          username?: string | null
          verification_country?: string | null
          verification_description?: string | null
          verification_level?: string | null
          verification_payment_status?: string | null
          verification_reviewed_at?: string | null
          verification_reviewed_by?: string | null
          verification_status?: string | null
          verification_submitted_at?: string | null
          wallet_balance?: number | null
          whatsapp_number?: string | null
          public_profile_enabled?: boolean
        }
        Update: {
          account_type?: string | null
          area?: string | null
          average_rating?: number | null
          avg_response_time_seconds?: number | null
          balance_non_withdrawable?: number | null
          balance_withdrawable?: number
          bio?: string | null
          biometric_enabled?: boolean | null
          boost_expires_at?: string | null
          business_name?: string | null
          business_registration_number?: string | null
          business_verified?: boolean | null
          celo_wallet_address?: string | null
          completed_jobs_count?: number | null
          connections_count?: number | null
          country_code?: string | null
          created_at?: string
          current_streak?: number | null
          email_2fa_enabled?: boolean | null
          email_confirmed?: boolean | null
          email_digest_frequency?: string | null
          email_notifications?: boolean | null
          email_verification_sent_at?: string | null
          email_verified?: boolean | null
          expert_level?: string
          expert_verified_at?: string | null
          face_selfie_url?: string | null
          face_verified?: boolean | null
          face_verified_at?: string | null
          facebook_url?: string | null
          full_name?: string | null
          google_meet_link?: string | null
          has_rated_platform?: boolean | null
          id?: string
          identity_verified?: boolean | null
          identity_verified_at?: string | null
          intro_video_thumbnail?: string | null
          intro_video_url?: string | null
          is_boosted?: boolean | null
          is_expert?: boolean | null
          is_premium?: boolean | null
          last_celo_balance?: number | null
          last_cusd_balance?: number | null
          last_login?: string | null
          last_login_at?: string | null
          last_signin_date?: string | null
          last_usdt_balance?: number | null
          lga_name?: string | null
          login_count?: number | null
          onboarding_completed?: boolean | null
          open_to_work?: boolean | null
          partner_id?: string | null
          phone_country_code?: string | null
          phone_number?: string | null
          phone_verified?: boolean | null
          portfolio_videos?: Json | null
          preferred_currency?: string | null
          premium_expires_at?: string | null
          premium_subscribed_at?: string | null
          profession?: string | null
          profile_picture_url?: string | null
          rating_count?: number | null
          rating_skipped_at?: string | null
          referral_code?: string | null
          risk_score?: number | null
          sms_job_alerts?: boolean | null
          state_id?: string | null
          state_name?: string | null
          telegram_user_id?: string | null
          telegram_username?: string | null
          timezone?: string | null
          total_earnings?: number | null
          total_transactions?: number | null
          totp_enabled?: boolean | null
          updated_at?: string
          user_id?: string
          user_mode?: string | null
          username?: string | null
          verification_country?: string | null
          verification_description?: string | null
          verification_level?: string | null
          verification_payment_status?: string | null
          verification_reviewed_at?: string | null
          verification_reviewed_by?: string | null
          verification_status?: string | null
          verification_submitted_at?: string | null
          wallet_balance?: number | null
          whatsapp_number?: string | null
          public_profile_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "profiles_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      project_completions: {
        Row: {
          amount: number | null
          chat_id: string | null
          client_confirmed: boolean
          client_confirmed_at: string | null
          client_id: string
          completed_at: string | null
          created_at: string
          description: string | null
          freelancer_confirmed: boolean
          freelancer_confirmed_at: string | null
          freelancer_id: string
          id: string
          initiated_by: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          chat_id?: string | null
          client_confirmed?: boolean
          client_confirmed_at?: string | null
          client_id: string
          completed_at?: string | null
          created_at?: string
          description?: string | null
          freelancer_confirmed?: boolean
          freelancer_confirmed_at?: string | null
          freelancer_id: string
          id?: string
          initiated_by: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number | null
          chat_id?: string | null
          client_confirmed?: boolean
          client_confirmed_at?: string | null
          client_id?: string
          completed_at?: string | null
          created_at?: string
          description?: string | null
          freelancer_confirmed?: boolean
          freelancer_confirmed_at?: string | null
          freelancer_id?: string
          id?: string
          initiated_by?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_completions_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
        ]
      }
      project_milestones: {
        Row: {
          amount: number
          client_feedback: string | null
          completed_at: string | null
          created_at: string | null
          deliverable_urls: string[] | null
          description: string | null
          due_date: string | null
          freelancer_notes: string | null
          id: string
          max_revisions: number | null
          order_id: string | null
          order_index: number
          released_at: string | null
          revision_count: number | null
          safepay_transaction_id: string | null
          status: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_feedback?: string | null
          completed_at?: string | null
          created_at?: string | null
          deliverable_urls?: string[] | null
          description?: string | null
          due_date?: string | null
          freelancer_notes?: string | null
          id?: string
          max_revisions?: number | null
          order_id?: string | null
          order_index: number
          released_at?: string | null
          revision_count?: number | null
          safepay_transaction_id?: string | null
          status?: string | null
          title: string
        }
        Update: {
          amount?: number
          client_feedback?: string | null
          completed_at?: string | null
          created_at?: string | null
          deliverable_urls?: string[] | null
          description?: string | null
          due_date?: string | null
          freelancer_notes?: string | null
          id?: string
          max_revisions?: number | null
          order_id?: string | null
          order_index?: number
          released_at?: string | null
          revision_count?: number | null
          safepay_transaction_id?: string | null
          status?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gig_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_milestones_safepay_transaction_id_fkey"
            columns: ["safepay_transaction_id"]
            isOneToOne: false
            referencedRelation: "safepay_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string | null
          created_at: string
          endpoint: string
          expiration_time: string | null
          id: string
          p256dh: string | null
          subscription: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth?: string | null
          created_at?: string
          endpoint: string
          expiration_time?: string | null
          id?: string
          p256dh?: string | null
          subscription: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          auth?: string | null
          created_at?: string
          endpoint?: string
          expiration_time?: string | null
          id?: string
          p256dh?: string | null
          subscription?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quidax_transactions: {
        Row: {
          created_at: string
          fiat_amount: number
          fiat_currency: string
          id: string
          quidax_data: Json | null
          reference: string
          status: string
          token: string
          token_amount: number | null
          transaction_type: string
          tx_hash: string | null
          updated_at: string
          user_id: string
          wallet_address: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fiat_amount: number
          fiat_currency?: string
          id?: string
          quidax_data?: Json | null
          reference: string
          status?: string
          token?: string
          token_amount?: number | null
          transaction_type: string
          tx_hash?: string | null
          updated_at?: string
          user_id: string
          wallet_address?: string | null
        }
        Update: {
          created_at?: string
          fiat_amount?: number
          fiat_currency?: string
          id?: string
          quidax_data?: Json | null
          reference?: string
          status?: string
          token?: string
          token_amount?: number | null
          transaction_type?: string
          tx_hash?: string | null
          updated_at?: string
          user_id?: string
          wallet_address?: string | null
        }
        Relationships: []
      }
      quiz_questions: {
        Row: {
          created_at: string
          explanation: string | null
          id: string
          options: NonNullable<Json>
          order_index: number | null
          points: number | null
          question_text: string
          question_type: string
          quiz_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          explanation?: string | null
          id?: string
          options?: NonNullable<Json>
          order_index?: number | null
          points?: number | null
          question_text: string
          question_type?: string
          quiz_id: string
        }
        Update: {
          created_at?: string
          explanation?: string | null
          id?: string
          options?: NonNullable<Json>
          order_index?: number | null
          points?: number | null
          question_text?: string
          question_type?: string
          quiz_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "section_quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          action: string
          count: number
          created_at: string
          id: string
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          action: string
          count?: number
          created_at?: string
          id?: string
          user_id: string
          window_start?: string
        }
        Update: {
          action?: string
          count?: number
          created_at?: string
          id?: string
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      referral_campaigns: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          provider_name: string
          referral_link: string
          reward_amount: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          provider_name: string
          referral_link: string
          reward_amount: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          provider_name?: string
          referral_link?: string
          reward_amount?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      referral_submissions: {
        Row: {
          admin_comment: string | null
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          proof_url: string | null
          status: string
          task_id: string
          text_explanation: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_comment?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          proof_url?: string | null
          status?: string
          task_id: string
          text_explanation?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_comment?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          proof_url?: string | null
          status?: string
          task_id?: string
          text_explanation?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_submissions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "referral_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_tasks: {
        Row: {
          auto_approve_at: string | null
          created_at: string
          creator_id: string | null
          description: string
          done_slots: number | null
          fee_paid: number | null
          id: string
          is_active: boolean
          is_admin_created: boolean | null
          reward: number
          status: string
          title: string
          total_slots: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_approve_at?: string | null
          created_at?: string
          creator_id?: string | null
          description: string
          done_slots?: number | null
          fee_paid?: number | null
          id?: string
          is_active?: boolean
          is_admin_created?: boolean | null
          reward: number
          status?: string
          title: string
          total_slots?: number | null
          updated_at?: string
        }
        Update: {
          auto_approve_at?: string | null
          created_at?: string
          creator_id?: string | null
          description?: string
          done_slots?: number | null
          fee_paid?: number | null
          id?: string
          is_active?: boolean
          is_admin_created?: boolean | null
          reward?: number
          status?: string
          title?: string
          total_slots?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          campaign_id: string | null
          completed_at: string | null
          created_at: string
          id: string
          points_earned: number | null
          proof_url: string | null
          referee_id: string
          referrer_id: string
          reward_earned: number | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          points_earned?: number | null
          proof_url?: string | null
          referee_id: string
          referrer_id: string
          reward_earned?: number | null
          status?: string | null
        }
        Update: {
          campaign_id?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          points_earned?: number | null
          proof_url?: string | null
          referee_id?: string
          referrer_id?: string
          reward_earned?: number | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_referrals_campaign"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "referral_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referee_id_fkey"
            columns: ["referee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "referrals_referee_id_fkey"
            columns: ["referee_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      reloadly_transactions: {
        Row: {
          country_code: string | null
          created_at: string
          failure_reason: string | null
          id: string
          local_amount: number | null
          local_currency: string | null
          metadata: Json | null
          nc_amount: number
          product_type: string
          provider: string | null
          recipient: string | null
          reloadly_transaction_id: string | null
          status: string
          updated_at: string
          usd_amount: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country_code?: string | null
          created_at?: string
          failure_reason?: string | null
          id?: string
          local_amount?: number | null
          local_currency?: string | null
          metadata?: Json | null
          nc_amount?: number
          product_type: string
          provider?: string | null
          recipient?: string | null
          reloadly_transaction_id?: string | null
          status?: string
          updated_at?: string
          usd_amount?: number | null
          user_id: string
        }
        Update: {
          country_code?: string | null
          created_at?: string
          failure_reason?: string | null
          id?: string
          local_amount?: number | null
          local_currency?: string | null
          metadata?: Json | null
          nc_amount?: number
          product_type?: string
          provider?: string | null
          recipient?: string | null
          reloadly_transaction_id?: string | null
          status?: string
          updated_at?: string
          usd_amount?: number | null
          user_id?: string
        }
        Relationships: []
      }
      safepay_actions: {
        Row: {
          action_by: string
          action_type: string
          created_at: string | null
          escrow_id: string
          id: number
          payload: Json | null
        }
        ComputedFields: never
        Insert: {
          action_by: string
          action_type: string
          created_at?: string | null
          escrow_id: string
          id?: never
          payload?: Json | null
        }
        Update: {
          action_by?: string
          action_type?: string
          created_at?: string | null
          escrow_id?: string
          id?: never
          payload?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "safepay_actions_escrow_id_fkey"
            columns: ["escrow_id"]
            isOneToOne: false
            referencedRelation: "escrow_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      safepay_payment_links: {
        Row: {
          amount: number
          context_id: string | null
          context_type: string
          created_at: string
          currency: string
          expires_at: string
          funded_at: string | null
          funding_wallet_transaction_id: string | null
          id: string
          note: string | null
          payer_id: string | null
          safepay_id: string | null
          seller_id: string
          short_code: string
          status: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          context_id?: string | null
          context_type?: string
          created_at?: string
          currency?: string
          expires_at?: string
          funded_at?: string | null
          funding_wallet_transaction_id?: string | null
          id?: string
          note?: string | null
          payer_id?: string | null
          safepay_id?: string | null
          seller_id: string
          short_code?: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          context_id?: string | null
          context_type?: string
          created_at?: string
          currency?: string
          expires_at?: string
          funded_at?: string | null
          funding_wallet_transaction_id?: string | null
          id?: string
          note?: string | null
          payer_id?: string | null
          safepay_id?: string | null
          seller_id?: string
          short_code?: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "safepay_payment_links_funding_wallet_transaction_id_fkey"
            columns: ["funding_wallet_transaction_id"]
            isOneToOne: true
            referencedRelation: "wallet_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "safepay_payment_links_safepay_id_fkey"
            columns: ["safepay_id"]
            isOneToOne: true
            referencedRelation: "safepay_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      safepay_transactions: {
        Row: {
          admin_ruling: string | null
          amount: number
          auto_release_at: string | null
          buyer_id: string | null
          cancel_approved_by: string | null
          cancel_requester_id: string | null
          cancelled_at: string | null
          completed_at: string | null
          created_at: string | null
          dispute_reason: string | null
          disputed_at: string | null
          expires_at: string | null
          funding_wallet_transaction_id: string | null
          id: string
          payment_link_id: string | null
          released_at: string | null
          seller_id: string | null
          status: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          admin_ruling?: string | null
          amount: number
          auto_release_at?: string | null
          buyer_id?: string | null
          cancel_approved_by?: string | null
          cancel_requester_id?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string | null
          dispute_reason?: string | null
          disputed_at?: string | null
          expires_at?: string | null
          funding_wallet_transaction_id?: string | null
          id?: string
          payment_link_id?: string | null
          released_at?: string | null
          seller_id?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          admin_ruling?: string | null
          amount?: number
          auto_release_at?: string | null
          buyer_id?: string | null
          cancel_approved_by?: string | null
          cancel_requester_id?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string | null
          dispute_reason?: string | null
          disputed_at?: string | null
          expires_at?: string | null
          funding_wallet_transaction_id?: string | null
          id?: string
          payment_link_id?: string | null
          released_at?: string | null
          seller_id?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "safepay_transactions_buyer_fk"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "safepay_transactions_buyer_fk"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "safepay_transactions_cancel_approver_fk"
            columns: ["cancel_approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "safepay_transactions_cancel_approver_fk"
            columns: ["cancel_approved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "safepay_transactions_cancel_requester_fk"
            columns: ["cancel_requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "safepay_transactions_cancel_requester_fk"
            columns: ["cancel_requester_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "safepay_transactions_funding_wallet_transaction_id_fkey"
            columns: ["funding_wallet_transaction_id"]
            isOneToOne: false
            referencedRelation: "wallet_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "safepay_transactions_payment_link_id_fkey"
            columns: ["payment_link_id"]
            isOneToOne: false
            referencedRelation: "safepay_payment_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "safepay_transactions_seller_fk"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "safepay_transactions_seller_fk"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      saved_jobs: {
        Row: {
          created_at: string | null
          id: string
          job_post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          job_post_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          job_post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_jobs_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_jobs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "saved_jobs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      saved_posts: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_posts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_searches: {
        Row: {
          created_at: string
          filters: Json | null
          id: string
          name: string
          query: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          filters?: Json | null
          id?: string
          name: string
          query: string
          user_id: string
        }
        Update: {
          created_at?: string
          filters?: Json | null
          id?: string
          name?: string
          query?: string
          user_id?: string
        }
        Relationships: []
      }
      section_quizzes: {
        Row: {
          created_at: string
          id: string
          is_randomized: boolean | null
          max_attempts: number | null
          pass_percentage: number | null
          section_id: string
          time_limit_minutes: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_randomized?: boolean | null
          max_attempts?: number | null
          pass_percentage?: number | null
          section_id: string
          time_limit_minutes?: number | null
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          is_randomized?: boolean | null
          max_attempts?: number | null
          pass_percentage?: number | null
          section_id?: string
          time_limit_minutes?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "section_quizzes_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "course_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      signup_consents: {
        Row: {
          accepted_at: string
          created_at: string
          id: string
          marketing_updates_opt_in: boolean
          privacy_version: string
          telegram_notifications_opt_in: boolean
          terms_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at: string
          created_at?: string
          id?: string
          marketing_updates_opt_in?: boolean
          privacy_version: string
          telegram_notifications_opt_in?: boolean
          terms_version: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          created_at?: string
          id?: string
          marketing_updates_opt_in?: boolean
          privacy_version?: string
          telegram_notifications_opt_in?: boolean
          terms_version?: string
          user_id?: string
        }
        Relationships: []
      }
      skill_endorsements: {
        Row: {
          created_at: string
          endorser_id: string
          id: string
          skill_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endorser_id: string
          id?: string
          skill_id: string
        }
        Update: {
          created_at?: string
          endorser_id?: string
          id?: string
          skill_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "skill_endorsements_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      skill_verifications: {
        Row: {
          attempts: number
          created_at: string
          id: string
          is_verified: boolean
          score: number
          skill_name: string
          updated_at: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          is_verified?: boolean
          score?: number
          skill_name: string
          updated_at?: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          is_verified?: boolean
          score?: number
          skill_name?: string
          updated_at?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      skills: {
        Row: {
          created_at: string
          id: string
          skill_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          skill_name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          skill_name?: string
          user_id?: string
        }
        Relationships: []
      }
      social_tasks: {
        Row: {
          created_at: string
          done_slots: number
          fee_paid: number | null
          id: number
          link: string
          platform: string
          reward: number
          reward_amount: number | null
          status: string
          task_giver_id: string
          total_slots: number
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_slots?: number
          fee_paid?: number | null
          id?: number
          link: string
          platform: string
          reward: number
          reward_amount?: number | null
          status?: string
          task_giver_id: string
          total_slots: number
          type: string
        }
        Update: {
          created_at?: string
          done_slots?: number
          fee_paid?: number | null
          id?: number
          link?: string
          platform?: string
          reward?: number
          reward_amount?: number | null
          status?: string
          task_giver_id?: string
          total_slots?: number
          type?: string
        }
        Relationships: []
      }
      social_tasks_progress: {
        Row: {
          created_at: string
          earner_id: string
          id: number
          screenshot_url: string | null
          status: string
          task_id: number
          text_explanation: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          earner_id: string
          id?: never
          screenshot_url?: string | null
          status?: string
          task_id: number
          text_explanation?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          earner_id?: string
          id?: never
          screenshot_url?: string | null
          status?: string
          task_id?: number
          text_explanation?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_tasks_progress_earner_id_fkey"
            columns: ["earner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "social_tasks_progress_earner_id_fkey"
            columns: ["earner_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "social_tasks_progress_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "social_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      stories: {
        Row: {
          background_color: string | null
          content: string | null
          created_at: string
          expires_at: string
          id: string
          media_type: string
          media_url: string | null
          privacy_setting: string | null
          user_id: string
          views_count: number
        }
        ComputedFields: never
        Insert: {
          background_color?: string | null
          content?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          media_type?: string
          media_url?: string | null
          privacy_setting?: string | null
          user_id: string
          views_count?: number
        }
        Update: {
          background_color?: string | null
          content?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          media_type?: string
          media_url?: string | null
          privacy_setting?: string | null
          user_id?: string
          views_count?: number
        }
        Relationships: []
      }
      story_views: {
        Row: {
          created_at: string
          id: string
          story_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          story_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          story_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_views_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          admin_response: string | null
          category: string
          created_at: string
          description: string
          email: string
          id: string
          name: string
          priority: string | null
          responded_at: string | null
          responded_by: string | null
          status: string | null
          subject: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_response?: string | null
          category: string
          created_at?: string
          description: string
          email: string
          id?: string
          name: string
          priority?: string | null
          responded_at?: string | null
          responded_by?: string | null
          status?: string | null
          subject: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          admin_response?: string | null
          category?: string
          created_at?: string
          description?: string
          email?: string
          id?: string
          name?: string
          priority?: string | null
          responded_at?: string | null
          responded_by?: string | null
          status?: string | null
          subject?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      survey_completions: {
        Row: {
          bitlabs_user_id: string
          callback_data: Json | null
          completed_at: string | null
          created_at: string
          id: string
          offer_id: string
          points_earned: number | null
          status: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bitlabs_user_id: string
          callback_data?: Json | null
          completed_at?: string | null
          created_at?: string
          id?: string
          offer_id: string
          points_earned?: number | null
          status?: string | null
          user_id: string
        }
        Update: {
          bitlabs_user_id?: string
          callback_data?: Json | null
          completed_at?: string | null
          created_at?: string
          id?: string
          offer_id?: string
          points_earned?: number | null
          status?: string | null
          user_id?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          key: string
          updated_at: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string | null
          value: string
        }
        Update: {
          key?: string
          updated_at?: string | null
          value?: string
        }
        Relationships: []
      }
      telegram_conversations: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          telegram_user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          telegram_user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          telegram_user_id?: string
        }
        Relationships: []
      }
      telegram_link_codes: {
        Row: {
          code: string
          created_at: string
          email: string
          expires_at: string
          id: string
          telegram_user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          email: string
          expires_at: string
          id?: string
          telegram_user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          telegram_user_id?: string
        }
        Relationships: []
      }
      todos: {
        Row: {
          done: boolean | null
          id: number
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          done?: boolean | null
          id?: never
          title: string
          user_id: string
        }
        Update: {
          done?: boolean | null
          id?: never
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      transaction_disputes: {
        Row: {
          admin_response: string | null
          counterparty_id: string | null
          created_at: string
          dispute_details: string | null
          dispute_reason: string
          dispute_type: string
          id: string
          resolved_at: string | null
          resolved_by: string | null
          safepay_id: string | null
          status: string
          transaction_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_response?: string | null
          counterparty_id?: string | null
          created_at?: string
          dispute_details?: string | null
          dispute_reason: string
          dispute_type?: string
          id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          safepay_id?: string | null
          status?: string
          transaction_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_response?: string | null
          counterparty_id?: string | null
          created_at?: string
          dispute_details?: string | null
          dispute_reason?: string
          dispute_type?: string
          id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          safepay_id?: string | null
          status?: string
          transaction_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          amount_nc: number | null
          amount_ngn: number | null
          balance_type: string
          created_at: string
          description: string | null
          fee_nc: number | null
          id: string
          metadata: Json | null
          payment_method: string | null
          recipient_id: string | null
          reference: string | null
          status: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          amount_nc?: number | null
          amount_ngn?: number | null
          balance_type: string
          created_at?: string
          description?: string | null
          fee_nc?: number | null
          id?: string
          metadata?: Json | null
          payment_method?: string | null
          recipient_id?: string | null
          reference?: string | null
          status?: string | null
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          amount_nc?: number | null
          amount_ngn?: number | null
          balance_type?: string
          created_at?: string
          description?: string | null
          fee_nc?: number | null
          id?: string
          metadata?: Json | null
          payment_method?: string | null
          recipient_id?: string | null
          reference?: string | null
          status?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "transactions_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      transfer_idempotency: {
        Row: {
          created_at: string
          idempotency_key: string
          request_fingerprint: string
          result: NonNullable<Json>
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          idempotency_key: string
          request_fingerprint: string
          result: NonNullable<Json>
          sender_id: string
        }
        Update: {
          created_at?: string
          idempotency_key?: string
          request_fingerprint?: string
          result?: NonNullable<Json>
          sender_id?: string
        }
        Relationships: []
      }
      trivia_questions: {
        Row: {
          category: string | null
          correct_answer: number
          created_at: string
          difficulty: string | null
          id: string
          is_active: boolean | null
          options: NonNullable<Json>
          question: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          correct_answer: number
          created_at?: string
          difficulty?: string | null
          id?: string
          is_active?: boolean | null
          options: NonNullable<Json>
          question: string
        }
        Update: {
          category?: string | null
          correct_answer?: number
          created_at?: string
          difficulty?: string | null
          id?: string
          is_active?: boolean | null
          options?: NonNullable<Json>
          question?: string
        }
        Relationships: []
      }
      two_factor_codes: {
        Row: {
          code: string
          created_at: string | null
          expires_at: string
          id: string
          type: string
          used: boolean | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string | null
          expires_at: string
          id?: string
          type: string
          used?: boolean | null
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string | null
          expires_at?: string
          id?: string
          type?: string
          used?: boolean | null
          user_id?: string
        }
        Relationships: []
      }
      usage_counters: {
        Row: {
          count: number
          key: string
          updated_at: string
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          key: string
          updated_at?: string
          user_id: string
          window_start?: string
        }
        Update: {
          count?: number
          key?: string
          updated_at?: string
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      user_certificates: {
        Row: {
          created_at: string
          credential_id: string | null
          credential_url: string | null
          expiry_date: string | null
          id: string
          issue_date: string | null
          issuer: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_id?: string | null
          credential_url?: string | null
          expiry_date?: string | null
          id?: string
          issue_date?: string | null
          issuer?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          credential_id?: string | null
          credential_url?: string | null
          expiry_date?: string | null
          id?: string
          issue_date?: string | null
          issuer?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_exam_attempts: {
        Row: {
          answers: Json | null
          completed_at: string | null
          exam_id: string
          id: string
          passed: boolean | null
          score_percentage: number
          started_at: string
          time_spent_seconds: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: Json | null
          completed_at?: string | null
          exam_id: string
          id?: string
          passed?: boolean | null
          score_percentage?: number
          started_at?: string
          time_spent_seconds?: number | null
          user_id: string
        }
        Update: {
          answers?: Json | null
          completed_at?: string | null
          exam_id?: string
          id?: string
          passed?: boolean | null
          score_percentage?: number
          started_at?: string
          time_spent_seconds?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_exam_attempts_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "course_final_exams"
            referencedColumns: ["id"]
          },
        ]
      }
      user_learning_stats: {
        Row: {
          created_at: string
          current_learning_level: string | null
          id: string
          last_activity_at: string | null
          primary_learning_path: string | null
          streak_days: number | null
          total_certificates_earned: number | null
          total_courses_completed: number | null
          total_courses_started: number | null
          total_quizzes_passed: number | null
          total_watch_time_minutes: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_learning_level?: string | null
          id?: string
          last_activity_at?: string | null
          primary_learning_path?: string | null
          streak_days?: number | null
          total_certificates_earned?: number | null
          total_courses_completed?: number | null
          total_courses_started?: number | null
          total_quizzes_passed?: number | null
          total_watch_time_minutes?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_learning_level?: string | null
          id?: string
          last_activity_at?: string | null
          primary_learning_path?: string | null
          streak_days?: number | null
          total_certificates_earned?: number | null
          total_courses_completed?: number | null
          total_courses_started?: number | null
          total_quizzes_passed?: number | null
          total_watch_time_minutes?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_presence: {
        Row: {
          is_online: boolean
          last_seen: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          is_online?: boolean
          last_seen?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          is_online?: boolean
          last_seen?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_quiz_attempts: {
        Row: {
          answers: Json | null
          completed_at: string | null
          id: string
          passed: boolean | null
          quiz_id: string
          score_percentage: number
          started_at: string
          time_spent_seconds: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: Json | null
          completed_at?: string | null
          id?: string
          passed?: boolean | null
          quiz_id: string
          score_percentage?: number
          started_at?: string
          time_spent_seconds?: number | null
          user_id: string
        }
        Update: {
          answers?: Json | null
          completed_at?: string | null
          id?: string
          passed?: boolean | null
          quiz_id?: string
          score_percentage?: number
          started_at?: string
          time_spent_seconds?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_quiz_attempts_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "section_quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          granted_at: string
          granted_by: string | null
          id: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_secrets: {
        Row: {
          api_key: string | null
          api_key_enabled: boolean
          api_key_hash: string | null
          api_key_last4: string | null
          backup_codes: string[] | null
          created_at: string
          encrypted_wallet: string | null
          id: string
          sandbox_api_key: string | null
          sandbox_api_key_hash: string | null
          sandbox_api_key_last4: string | null
          totp_secret: string | null
          transaction_pin: string | null
          transaction_pin_hash: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          api_key?: string | null
          api_key_enabled?: boolean
          api_key_hash?: string | null
          api_key_last4?: string | null
          backup_codes?: string[] | null
          created_at?: string
          encrypted_wallet?: string | null
          id?: string
          sandbox_api_key?: string | null
          sandbox_api_key_hash?: string | null
          sandbox_api_key_last4?: string | null
          totp_secret?: string | null
          transaction_pin?: string | null
          transaction_pin_hash?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          api_key?: string | null
          api_key_enabled?: boolean
          api_key_hash?: string | null
          api_key_last4?: string | null
          backup_codes?: string[] | null
          created_at?: string
          encrypted_wallet?: string | null
          id?: string
          sandbox_api_key?: string | null
          sandbox_api_key_hash?: string | null
          sandbox_api_key_last4?: string | null
          totp_secret?: string | null
          transaction_pin?: string | null
          transaction_pin_hash?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_section_progress: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          quiz_passed: boolean | null
          section_id: string
          updated_at: string
          user_id: string
          video_watched_percentage: number | null
          watch_time_seconds: number | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          quiz_passed?: boolean | null
          section_id: string
          updated_at?: string
          user_id: string
          video_watched_percentage?: number | null
          watch_time_seconds?: number | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          quiz_passed?: boolean | null
          section_id?: string
          updated_at?: string
          user_id?: string
          video_watched_percentage?: number | null
          watch_time_seconds?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "user_section_progress_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "course_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      user_violations: {
        Row: {
          ban_expires_at: string | null
          group_id: string | null
          id: string
          is_banned: boolean | null
          last_violation_at: string
          user_id: string
          violation_count: number | null
        }
        ComputedFields: never
        Insert: {
          ban_expires_at?: string | null
          group_id?: string | null
          id?: string
          is_banned?: boolean | null
          last_violation_at?: string
          user_id: string
          violation_count?: number | null
        }
        Update: {
          ban_expires_at?: string | null
          group_id?: string | null
          id?: string
          is_banned?: boolean | null
          last_violation_at?: string
          user_id?: string
          violation_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "user_violations_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      user_wallets: {
        Row: {
          balance: number | null
          created_at: string | null
          escrow_hold: number | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number | null
          created_at?: string | null
          escrow_hold?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          balance?: number | null
          created_at?: string | null
          escrow_hold?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      wallet_adjustments_audit: {
        Row: {
          adjusted_at: string
          id: number
          old_balance_non_withdrawable: number | null
          old_balance_withdrawable: number | null
          old_wallet_balance: number | null
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          adjusted_at?: string
          id?: never
          old_balance_non_withdrawable?: number | null
          old_balance_withdrawable?: number | null
          old_wallet_balance?: number | null
          reason: string
          user_id: string
        }
        Update: {
          adjusted_at?: string
          id?: never
          old_balance_non_withdrawable?: number | null
          old_balance_withdrawable?: number | null
          old_wallet_balance?: number | null
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          kind: string
          metadata: Json | null
          reference: string | null
          safepay_id: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          id?: string
          kind: string
          metadata?: Json | null
          reference?: string | null
          safepay_id?: string | null
          status?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          kind?: string
          metadata?: Json | null
          reference?: string | null
          safepay_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_safepay_id_fkey"
            columns: ["safepay_id"]
            isOneToOne: false
            referencedRelation: "safepay_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_user_fk"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "wallet_transactions_user_fk"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["user_id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance: number
          last_update: string
          pending_balance: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          last_update?: string
          pending_balance?: number | null
          user_id: string
        }
        Update: {
          balance?: number
          last_update?: string
          pending_balance?: number | null
          user_id?: string
        }
        Relationships: []
      }
      webhook_logs: {
        Row: {
          created_at: string
          delivered_at: string | null
          delivery_duration_ms: number | null
          error_message: string | null
          event_type: string
          id: string
          payload: NonNullable<Json>
          response_body: string | null
          response_status: number | null
          retry_count: number | null
          success: boolean | null
          webhook_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivered_at?: string | null
          delivery_duration_ms?: number | null
          error_message?: string | null
          event_type: string
          id?: string
          payload: NonNullable<Json>
          response_body?: string | null
          response_status?: number | null
          retry_count?: number | null
          success?: boolean | null
          webhook_id: string
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          delivery_duration_ms?: number | null
          error_message?: string | null
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          response_body?: string | null
          response_status?: number | null
          retry_count?: number | null
          success?: boolean | null
          webhook_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_logs_webhook_id_fkey"
            columns: ["webhook_id"]
            isOneToOne: false
            referencedRelation: "developer_webhooks"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawal_balance_reservations: {
        Row: {
          amount: number
          created_at: string
          reference: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          reference: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          reference?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      withdrawal_pin_attempts: {
        Row: {
          failed_attempts: number
          locked_until: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          failed_attempts?: number
          locked_until?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          failed_attempts?: number
          locked_until?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      work_diary_entries: {
        Row: {
          activity_level: number | null
          approved_at: string | null
          approved_by: string | null
          billable: boolean | null
          created_at: string | null
          description: string | null
          duration_minutes: number | null
          ended_at: string | null
          hourly_rate: number | null
          id: string
          is_approved: boolean | null
          is_manual: boolean | null
          order_id: string | null
          payment_status: string | null
          screenshot_url: string | null
          started_at: string
          task_id: string | null
          user_id: string
          workroom_id: string | null
        }
        ComputedFields: never
        Insert: {
          activity_level?: number | null
          approved_at?: string | null
          approved_by?: string | null
          billable?: boolean | null
          created_at?: string | null
          description?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          hourly_rate?: number | null
          id?: string
          is_approved?: boolean | null
          is_manual?: boolean | null
          order_id?: string | null
          payment_status?: string | null
          screenshot_url?: string | null
          started_at: string
          task_id?: string | null
          user_id: string
          workroom_id?: string | null
        }
        Update: {
          activity_level?: number | null
          approved_at?: string | null
          approved_by?: string | null
          billable?: boolean | null
          created_at?: string | null
          description?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          hourly_rate?: number | null
          id?: string
          is_approved?: boolean | null
          is_manual?: boolean | null
          order_id?: string | null
          payment_status?: string | null
          screenshot_url?: string | null
          started_at?: string
          task_id?: string | null
          user_id?: string
          workroom_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_diary_entries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gig_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_diary_entries_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "workroom_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_diary_entries_workroom_id_fkey"
            columns: ["workroom_id"]
            isOneToOne: false
            referencedRelation: "workrooms"
            referencedColumns: ["id"]
          },
        ]
      }
      workroom_activities: {
        Row: {
          activity_type: string
          created_at: string | null
          description: string | null
          id: string
          metadata: Json | null
          related_file_id: string | null
          related_task_id: string | null
          user_id: string
          workroom_id: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          created_at?: string | null
          description?: string | null
          id?: string
          metadata?: Json | null
          related_file_id?: string | null
          related_task_id?: string | null
          user_id: string
          workroom_id: string
        }
        Update: {
          activity_type?: string
          created_at?: string | null
          description?: string | null
          id?: string
          metadata?: Json | null
          related_file_id?: string | null
          related_task_id?: string | null
          user_id?: string
          workroom_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workroom_activities_related_task_id_fkey"
            columns: ["related_task_id"]
            isOneToOne: false
            referencedRelation: "workroom_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workroom_activities_workroom_id_fkey"
            columns: ["workroom_id"]
            isOneToOne: false
            referencedRelation: "workrooms"
            referencedColumns: ["id"]
          },
        ]
      }
      workroom_comments: {
        Row: {
          content: string
          created_at: string | null
          file_id: string | null
          id: string
          mentions: string[] | null
          task_id: string | null
          updated_at: string | null
          user_id: string
          workroom_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string | null
          file_id?: string | null
          id?: string
          mentions?: string[] | null
          task_id?: string | null
          updated_at?: string | null
          user_id: string
          workroom_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          file_id?: string | null
          id?: string
          mentions?: string[] | null
          task_id?: string | null
          updated_at?: string | null
          user_id?: string
          workroom_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workroom_comments_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "workroom_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workroom_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "workroom_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workroom_comments_workroom_id_fkey"
            columns: ["workroom_id"]
            isOneToOne: false
            referencedRelation: "workrooms"
            referencedColumns: ["id"]
          },
        ]
      }
      workroom_files: {
        Row: {
          created_at: string | null
          file_name: string
          file_size: number | null
          file_type: string | null
          file_url: string
          id: string
          parent_file_id: string | null
          task_id: string | null
          uploaded_by: string
          version: number | null
          workroom_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          file_name: string
          file_size?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          parent_file_id?: string | null
          task_id?: string | null
          uploaded_by: string
          version?: number | null
          workroom_id: string
        }
        Update: {
          created_at?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          parent_file_id?: string | null
          task_id?: string | null
          uploaded_by?: string
          version?: number | null
          workroom_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workroom_files_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "workroom_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workroom_files_workroom_id_fkey"
            columns: ["workroom_id"]
            isOneToOne: false
            referencedRelation: "workrooms"
            referencedColumns: ["id"]
          },
        ]
      }
      workroom_members: {
        Row: {
          hourly_rate: number | null
          id: string
          joined_at: string | null
          permissions: string[] | null
          role: string | null
          user_id: string
          workroom_id: string
        }
        ComputedFields: never
        Insert: {
          hourly_rate?: number | null
          id?: string
          joined_at?: string | null
          permissions?: string[] | null
          role?: string | null
          user_id: string
          workroom_id: string
        }
        Update: {
          hourly_rate?: number | null
          id?: string
          joined_at?: string | null
          permissions?: string[] | null
          role?: string | null
          user_id?: string
          workroom_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workroom_members_workroom_id_fkey"
            columns: ["workroom_id"]
            isOneToOne: false
            referencedRelation: "workrooms"
            referencedColumns: ["id"]
          },
        ]
      }
      workroom_tasks: {
        Row: {
          actual_hours: number | null
          assigned_to: string | null
          completed_at: string | null
          created_at: string | null
          created_by: string
          description: string | null
          due_date: string | null
          estimated_hours: number | null
          id: string
          priority: string | null
          status: string | null
          title: string
          updated_at: string | null
          workroom_id: string
        }
        ComputedFields: never
        Insert: {
          actual_hours?: number | null
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string | null
          created_by: string
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          id?: string
          priority?: string | null
          status?: string | null
          title: string
          updated_at?: string | null
          workroom_id: string
        }
        Update: {
          actual_hours?: number | null
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string | null
          created_by?: string
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          id?: string
          priority?: string | null
          status?: string | null
          title?: string
          updated_at?: string | null
          workroom_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workroom_tasks_workroom_id_fkey"
            columns: ["workroom_id"]
            isOneToOne: false
            referencedRelation: "workrooms"
            referencedColumns: ["id"]
          },
        ]
      }
      workrooms: {
        Row: {
          contract_id: string | null
          created_at: string | null
          deadline: string | null
          description: string | null
          hourly_rate: number | null
          id: string
          job_id: string | null
          name: string
          owner_id: string
          payment_type: string | null
          project_type: string | null
          spent_budget: number | null
          status: string | null
          total_budget: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          contract_id?: string | null
          created_at?: string | null
          deadline?: string | null
          description?: string | null
          hourly_rate?: number | null
          id?: string
          job_id?: string | null
          name: string
          owner_id: string
          payment_type?: string | null
          project_type?: string | null
          spent_budget?: number | null
          status?: string | null
          total_budget?: number | null
          updated_at?: string | null
        }
        Update: {
          contract_id?: string | null
          created_at?: string | null
          deadline?: string | null
          description?: string | null
          hourly_rate?: number | null
          id?: string
          job_id?: string | null
          name?: string
          owner_id?: string
          payment_type?: string | null
          project_type?: string | null
          spent_budget?: number | null
          status?: string | null
          total_budget?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workrooms_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      expert_applications_public: {
        Row: {
          id: string | null
          location_area: string | null
          location_lga: string | null
          location_state: string | null
          portfolio_link: string | null
          reviewed_at: string | null
          skill_category: string | null
          status: string | null
          submitted_at: string | null
          user_id: string | null
          work_samples_urls: string[] | null
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          id?: string | null
          location_area?: string | null
          location_lga?: string | null
          location_state?: string | null
          portfolio_link?: string | null
          reviewed_at?: string | null
          skill_category?: string | null
          status?: string | null
          submitted_at?: string | null
          user_id?: string | null
          work_samples_urls?: string[] | null
          years_experience?: number | null
        }
        Update: {
          id?: string | null
          location_area?: string | null
          location_lga?: string | null
          location_state?: string | null
          portfolio_link?: string | null
          reviewed_at?: string | null
          skill_category?: string | null
          status?: string | null
          submitted_at?: string | null
          user_id?: string | null
          work_samples_urls?: string[] | null
          years_experience?: number | null
        }
        Relationships: []
      }
      profiles_public: {
        Row: {
          account_type: string | null
          area: string | null
          average_rating: number | null
          bio: string | null
          boost_expires_at: string | null
          business_name: string | null
          business_verified: boolean | null
          completed_jobs_count: number | null
          connections_count: number | null
          country_code: string | null
          created_at: string | null
          expert_verified_at: string | null
          facebook_url: string | null
          full_name: string | null
          google_meet_link: string | null
          id: string | null
          intro_video_thumbnail: string | null
          intro_video_url: string | null
          is_boosted: boolean | null
          is_expert: boolean | null
          is_premium: boolean | null
          lga_name: string | null
          open_to_work: boolean | null
          portfolio_videos: Json | null
          premium_expires_at: string | null
          profession: string | null
          profile_picture_url: string | null
          rating_count: number | null
          referral_code: string | null
          state_name: string | null
          total_earnings: number | null
          total_transactions: number | null
          updated_at: string | null
          user_id: string | null
          user_mode: string | null
          verification_status: string | null
          whatsapp_number: string | null
        }
        ComputedFields: never
        Insert: {
          account_type?: string | null
          area?: string | null
          average_rating?: number | null
          bio?: string | null
          boost_expires_at?: string | null
          business_name?: string | null
          business_verified?: boolean | null
          completed_jobs_count?: number | null
          connections_count?: number | null
          country_code?: string | null
          created_at?: string | null
          expert_verified_at?: string | null
          facebook_url?: string | null
          full_name?: string | null
          google_meet_link?: string | null
          id?: string | null
          intro_video_thumbnail?: string | null
          intro_video_url?: string | null
          is_boosted?: boolean | null
          is_expert?: boolean | null
          is_premium?: boolean | null
          lga_name?: string | null
          open_to_work?: boolean | null
          portfolio_videos?: Json | null
          premium_expires_at?: string | null
          profession?: string | null
          profile_picture_url?: string | null
          rating_count?: number | null
          referral_code?: never
          state_name?: string | null
          total_earnings?: never
          total_transactions?: never
          updated_at?: string | null
          user_id?: string | null
          user_mode?: string | null
          verification_status?: string | null
          whatsapp_number?: never
        }
        Update: {
          account_type?: string | null
          area?: string | null
          average_rating?: number | null
          bio?: string | null
          boost_expires_at?: string | null
          business_name?: string | null
          business_verified?: boolean | null
          completed_jobs_count?: number | null
          connections_count?: number | null
          country_code?: string | null
          created_at?: string | null
          expert_verified_at?: string | null
          facebook_url?: string | null
          full_name?: string | null
          google_meet_link?: string | null
          id?: string | null
          intro_video_thumbnail?: string | null
          intro_video_url?: string | null
          is_boosted?: boolean | null
          is_expert?: boolean | null
          is_premium?: boolean | null
          lga_name?: string | null
          open_to_work?: boolean | null
          portfolio_videos?: Json | null
          premium_expires_at?: string | null
          profession?: string | null
          profile_picture_url?: string | null
          rating_count?: number | null
          referral_code?: never
          state_name?: string | null
          total_earnings?: never
          total_transactions?: never
          updated_at?: string | null
          user_id?: string | null
          user_mode?: string | null
          verification_status?: string | null
          whatsapp_number?: never
        }
        Relationships: []
      }
    }
    Functions: {
      accept_admin_invitation: { Args: { p_token: string }; Returns: Json }
      accept_chat_intro: { Args: { p_intro_id: string }; Returns: string }
      accept_safepay:
        | {
            Args: { p_acceptor: string; p_escrow_id: string }
            Returns: undefined
          }
        | { Args: { p_safepay_id: string }; Returns: undefined }
      admin_adjust_user_wallet: {
        Args: {
          p_amount: number
          p_direction: string
          p_reason: string
          p_user_id: string
        }
        Returns: Json
      }
      admin_approve_manual_deposit: {
        Args: { p_admin_notes?: string; p_amount: number; p_deposit_id: string }
        Returns: Json
      }
      admin_claim_payout_approval: {
        Args: { p_admin_id: string; p_payout_id: string }
        Returns: Json
      }
      admin_create_institutional_partner: {
        Args: {
          p_name: string
          p_partner_cut_pct: number
          p_payout_info?: Json
          p_platform_fee_pct: number
          p_slug: string
          p_website_url?: string
        }
        Returns: Json
      }
      admin_finalize_payout_approval: {
        Args: { p_admin_id: string; p_payout_id: string }
        Returns: Json
      }
      admin_list_institutional_partners: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_list_problem_transactions: {
        Args: { p_days?: number; p_limit?: number }
        Returns: {
          amount: number
          category: string
          created_at: string
          currency: string
          details: Json
          id: string
          problem: string
          reason: string
          reference: string
          source: string
          status: string
          user_id: string
          user_name: string
        }[]
      }
      admin_lookup_profile_by_wallet: {
        Args: { _wallet: string }
        Returns: {
          celo_wallet_address: string
          user_id: string
        }[]
      }
      admin_record_institutional_partner_payout: {
        Args: { p_amount: number; p_notes?: string; p_partner_id: string }
        Returns: Json
      }
      admin_reject_manual_deposit: {
        Args: { p_admin_notes?: string; p_deposit_id: string }
        Returns: Json
      }
      admin_reject_payout_atomic: {
        Args: { p_admin_id: string; p_payout_id: string; p_reason?: string }
        Returns: Json
      }
      admin_release_fundraising_funds: {
        Args: { p_admin_id: string; p_fundraising_id: string }
        Returns: Json
      }
      admin_resolve_safepay_dispute: {
        Args: { p_dispute_id: string; p_response?: string; p_ruling: string }
        Returns: undefined
      }
      admin_review_expert_verification: {
        Args: { p_status: string; p_user_id: string }
        Returns: Json
      }
      admin_review_identity_submission: {
        Args: { p_decision: string; p_id: string; p_reason?: string }
        Returns: Json
      }
      admin_set_account_restriction: {
        Args: {
          p_lift?: boolean
          p_lift_reason?: string
          p_reason: string
          p_user_id: string
        }
        Returns: Json
      }
      admin_set_institutional_partner_active: {
        Args: { p_is_active: boolean; p_partner_id: string }
        Returns: boolean
      }
      approve_referral_submission: {
        Args: { p_admin_comment?: string; p_submission_id: string }
        Returns: Json
      }
      attach_institutional_partner_attribution: {
        Args: { p_slug: string }
        Returns: boolean
      }
      auto_approve_user_task_submissions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      auto_release_developer_escrows: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      auto_release_safepay: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      boost_expert_profile: {
        Args: {
          p_amount: number
          p_duration_days: number
          p_package_name: string
        }
        Returns: Json
      }
      boost_gig: { Args: { p_amount: number; p_gig_id: string }; Returns: Json }
      boost_post: {
        Args: { p_amount: number; p_post_id: string }
        Returns: Json
      }
      calculate_comment_engagement: {
        Args: { p_comment_id: string }
        Returns: number
      }
      calculate_nc_amount: {
        Args: { amount_ngn: number; payment_method?: string }
        Returns: number
      }
      can_access_class_room: { Args: { p_topic: string }; Returns: boolean }
      can_view_purchased_digital_product: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      cancel_gig_order: {
        Args: { p_order_id: string; p_reason: string }
        Returns: Json
      }
      cancel_hire_contract: {
        Args: { p_contract_id: string; p_reason: string }
        Returns: Json
      }
      cancel_safepay_proposal: {
        Args: { p_safepay_id: string }
        Returns: undefined
      }
      check_action_allowed: {
        Args: { p_action: string; p_user_id: string }
        Returns: Json
      }
      check_and_increment_rate_limit: {
        Args: { p_endpoint: string; p_limit: number; p_user_id: string }
        Returns: {
          allowed: boolean
          remaining: number
        }[]
      }
      check_ip_signup_limit: { Args: { check_ip: string }; Returns: Json }
      check_is_admin: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          has_role: boolean
          is_admin: boolean
          user_id: string
        }[]
      }
      check_premium_status: { Args: { p_user_id: string }; Returns: boolean }
      check_rate_limit: {
        Args: {
          action_name: string
          max_requests?: number
          window_minutes?: number
        }
        Returns: boolean
      }
      cleanup_expired_2fa_codes: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_expired_telegram_codes: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_old_telegram_conversations: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      clear_mfa_recovery_codes: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      commit_withdrawable_balance: {
        Args: { p_reference: string }
        Returns: boolean
      }
      complete_gig_order: { Args: { p_order_id: string }; Returns: Json }
      complete_hire_contract: { Args: { p_contract_id: string }; Returns: Json }
      compute_expert_level: { Args: { _user_id: string }; Returns: string }
      confirm_contract_in_person: {
        Args: { p_contract_id: string }
        Returns: Json
      }
      confirm_physical_work_meeting: {
        Args: { p_session_id: string }
        Returns: Json
      }
      confirm_project_completion: {
        Args: { p_completion_id: string }
        Returns: {
          amount: number | null
          chat_id: string | null
          client_confirmed: boolean
          client_confirmed_at: string | null
          client_id: string
          completed_at: string | null
          created_at: string
          description: string | null
          freelancer_confirmed: boolean
          freelancer_confirmed_at: string | null
          freelancer_id: string
          id: string
          initiated_by: string
          title: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "project_completions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      consume_ai_request: { Args: Record<PropertyKey, never>; Returns: Json }
      consume_geocode_quota: {
        Args: {
          p_bucket_key: string
          p_limit: number
          p_window_seconds: number
        }
        Returns: number
      }
      consume_mfa_recovery_code: {
        Args: { p_code_hash: string; p_user_id: string }
        Returns: boolean
      }
      contribute_to_fundraising: {
        Args: {
          p_amount: number
          p_contributor_id: string
          p_fundraising_id: string
        }
        Returns: Json
      }
      convert_nc_balance: {
        Args: {
          p_input_amount?: number
          p_output_amount?: number
          p_user_id: string
        }
        Returns: Json
      }
      create_payout_request: {
        Args: {
          p_amount: number
          p_bank_details: Json
          p_method: string
          p_request_key: string
        }
        Returns: {
          payout_id: string
          transfer_reference: string
          was_existing: boolean
        }[]
      }
      create_safepay_payment_link: {
        Args: { p_amount: number; p_expires_hours?: number; p_note?: string }
        Returns: Json
      }
      create_user_referral_task: {
        Args: {
          p_description: string
          p_reward: number
          p_title: string
          p_total_slots: number
        }
        Returns: Json
      }
      credit_platform_revenue: {
        Args: {
          p_amount: number
          p_meta?: Json
          p_payer: string
          p_ref: string
          p_source: string
        }
        Returns: undefined
      }
      credit_user_balances: {
        Args: { p_user_id: string; p_wallet: number; p_withdrawable?: number }
        Returns: boolean
      }
      debit_user_balances: {
        Args: { p_amount: number; p_user_id: string }
        Returns: boolean
      }
      decline_chat_intro: { Args: { p_intro_id: string }; Returns: undefined }
      deduct_nc_balance: {
        Args: { p_amount: number; p_user_id: string }
        Returns: boolean
      }
      developer_charge_consume_atomic: {
        Args: { p_payer_user_id: string; p_session_id: string }
        Returns: Json
      }
      developer_payout_atomic: {
        Args: {
          p_amount: number
          p_description?: string
          p_developer_id: string
          p_recipient_user_id: string
          p_reference: string
        }
        Returns: Json
      }
      enroll_in_course: { Args: { p_course_id: string }; Returns: Json }
      ensure_user_wallet_row: { Args: { _user_id: string }; Returns: undefined }
      expire_expert_boosts: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      expire_stale_classes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      file_dispute_safepay: {
        Args: { p_reason: string; p_safepay_id: string }
        Returns: undefined
      }
      finish_physical_work_safety: {
        Args: { p_cancel?: boolean; p_session_id: string }
        Returns: Json
      }
      fund_developer_escrow: {
        Args: { p_developer_id: string; p_escrow_id: string }
        Returns: Json
      }
      fund_safepay_payment_link: {
        Args: { p_pin: string; p_short_code: string }
        Returns: Json
      }
      generate_api_key: { Args: Record<PropertyKey, never>; Returns: string }
      generate_certificate_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_profile_username: {
        Args: { _full_name: string; _user_id: string }
        Returns: string
      }
      generate_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_sandbox_api_key: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_verification_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_webhook_secret: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_connected_profile_info: {
        Args: { target_user_id: string }
        Returns: {
          area: string
          bio: string
          connections_count: number
          created_at: string
          expert_verified_at: string
          full_name: string
          id: string
          is_expert: boolean
          lga_name: string
          phone_number: string
          profession: string
          profile_picture_url: string
          state_name: string
          user_id: string
        }[]
      }
      get_landing_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_financial_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          balance_withdrawable: number
          celo_wallet_address: string
          phone_number: string
          wallet_balance: number
          whatsapp_number: string
        }[]
      }
      get_payment_request_by_short_code: {
        Args: { _short_code: string }
        Returns: {
          amount: number
          created_at: string
          creator_user_id: string
          expires_at: string
          id: string
          note: string
          paid_at: string
          short_code: string
          status: string
        }[]
      }
      get_personalized_connections: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          average_rating: number
          full_name: string
          is_expert: boolean
          lga_name: string
          profession: string
          profile_picture_url: string
          relevance_score: number
          state_name: string
          user_id: string
        }[]
      }
      get_personalized_courses: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          average_rating: number
          course_category: string
          created_at: string
          description: string
          duration_hours: number
          enrollment_count: number
          id: string
          instructor_name: string
          is_demo: boolean
          level: string
          price: number
          relevance_score: number
          review_count: number
          thumbnail_url: string
          title: string
        }[]
      }
      get_personalized_experts: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          area: string
          average_rating: number
          bio: string
          boost_expires_at: string
          connections_count: number
          expert_verified_at: string
          full_name: string
          is_boosted: boolean
          is_expert: boolean
          is_premium: boolean
          is_verified_expert: boolean
          lga_name: string
          premium_expires_at: string
          profession: string
          profile_picture_url: string
          rating_count: number
          relevance_score: number
          skill_category: string
          state_name: string
          user_id: string
          years_experience: number
        }[]
      }
      get_personalized_feed: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          boost_amount: number
          boosted_at: string
          comments_count: number
          content: string
          content_type: string
          created_at: string
          id: string
          likes_count: number
          media_urls: string[]
          metadata: Json
          relevance_score: number
          shares_count: number
          status: string
          title: string
          updated_at: string
          user_id: string
          views_count: number
          visibility: string
        }[]
      }
      get_personalized_fundraisings: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          backer_count: number
          category: string
          creator_id: string
          creator_name: string
          creator_picture: string
          deadline: string
          description: string
          featured_image_url: string
          goal_amount: number
          id: string
          is_verified: boolean
          location: string
          progress_percent: number
          raised_amount: number
          relevance_score: number
          title: string
        }[]
      }
      get_personalized_gigs: {
        Args: {
          p_community?: string
          p_limit?: number
          p_offset?: number
          p_state?: string
          p_user_id: string
        }
        Returns: {
          average_rating: number
          boost_amount: number
          category: string
          created_at: string
          description: string
          id: string
          photo_urls: string[]
          price: number
          relevance_score: number
          review_count: number
          seller_area: string
          seller_id: string
          seller_is_expert: boolean
          seller_is_premium: boolean
          seller_lga: string
          seller_name: string
          seller_picture: string
          seller_rating: number
          seller_state: string
          status: string
          title: string
        }[]
      }
      get_personalized_groups: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          area: string
          category: string
          description: string
          group_lead_id: string
          group_lead_name: string
          id: string
          lga_name: string
          member_count: number
          name: string
          relevance_score: number
          state_name: string
        }[]
      }
      get_personalized_job_posts: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          application_deadline: string
          applications_count: number
          budget_max: number
          budget_min: number
          company_name: string
          created_at: string
          description: string
          experience_level: string
          id: string
          is_remote: boolean
          job_type: string
          location: string
          poster_name: string
          poster_picture: string
          poster_profession: string
          relevance_score: number
          required_skills: string[]
          title: string
          user_id: string
          views_count: number
        }[]
      }
      get_personalized_jobs: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          budget_max: number
          budget_min: number
          created_at: string
          description: string
          id: string
          job_type: string
          location: string
          poster_id: string
          poster_name: string
          poster_picture: string
          poster_profession: string
          relevance_score: number
          required_skills: string[]
          status: string
          title: string
        }[]
      }
      get_personalized_products: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          average_rating: number
          category: string
          description: string
          download_count: number
          id: string
          is_demo: boolean
          is_verified: boolean
          preview_url: string
          price: number
          relevance_score: number
          review_count: number
          seller_name: string
          seller_picture: string
          title: string
        }[]
      }
      get_public_expert: {
        Args: { _slug: string }
        Returns: {
          area: string
          average_rating: number
          bio: string
          expert_level: string
          full_name: string
          is_verified_expert: boolean
          lga_name: string
          portfolio_link: string
          profession: string
          profile_picture_url: string
          skill_category: string
          state_name: string
          user_id: string
          username: string
          years_experience: number
        }[]
      }
      get_public_experts: {
        Args: Record<PropertyKey, never>
        Returns: {
          average_rating: number
          bio: string
          expert_verified_at: string
          full_name: string
          is_verified_expert: boolean
          profession: string
          profile_picture_url: string
          rating_count: number
          skill_category: string
          state_name: string
          updated_at: string
          user_id: string
          username: string
          years_experience: number
        }[]
      }
      get_public_gigs: {
        Args: Record<PropertyKey, never>
        Returns: {
          category: string
          created_at: string
          description: string
          id: string
          photo_urls: string[]
          price: number
          seller_name: string
          seller_picture: string
          seller_profession: string
          seller_username: string
          status: string
          title: string
          user_id: string
        }[]
      }
      get_public_institutional_partner: {
        Args: { p_slug: string }
        Returns: Json
      }
      get_public_job: {
        Args: { _job_id: string }
        Returns: {
          application_deadline: string
          budget_max: number
          budget_min: number
          company_name: string
          created_at: string
          currency: string
          description: string
          experience_level: string
          id: string
          job_type: string
          location: string
          poster_name: string
          poster_username: string
          required_skills: string[]
          title: string
          user_id: string
        }[]
      }
      get_public_jobs: {
        Args: Record<PropertyKey, never>
        Returns: {
          budget_max: number
          budget_min: number
          company_name: string
          created_at: string
          description: string
          id: string
          job_type: string
          location: string
          poster_name: string
          poster_username: string
          required_skills: string[]
          status: string
          title: string
          user_id: string
        }[]
      }
      get_public_profile_by_id: {
        Args: { _user_id: string }
        Returns: {
          area: string
          average_rating: number
          bio: string
          expert_verified_at: string
          full_name: string
          is_expert: boolean
          is_verified_expert: boolean
          lga_name: string
          profession: string
          profile_picture_url: string
          rating_count: number
          skill_category: string
          state_name: string
          updated_at: string
          user_id: string
          username: string
          years_experience: number
        }[]
      }
      get_public_profile_by_id_for_seo: {
        Args: { _user_id: string }
        Returns: {
          area: string
          average_rating: number
          bio: string
          expert_verified_at: string
          full_name: string
          is_expert: boolean
          is_verified_expert: boolean
          lga_name: string
          profession: string
          profile_picture_url: string
          rating_count: number
          skill_category: string
          state_name: string
          updated_at: string
          user_id: string
          username: string
          years_experience: number
        }[]
      }
      get_public_profile_by_username: {
        Args: { _username: string }
        Returns: {
          area: string
          average_rating: number
          bio: string
          expert_verified_at: string
          full_name: string
          is_expert: boolean
          lga_name: string
          profession: string
          profile_picture_url: string
          rating_count: number
          state_name: string
          updated_at: string
          user_id: string
          username: string
        }[]
      }
      get_public_profile_info: {
        Args: { target_user_id: string }
        Returns: {
          bio: string
          created_at: string
          expert_verified_at: string
          full_name: string
          id: string
          is_expert: boolean
          profession: string
          profile_picture_url: string
          user_id: string
        }[]
      }
      get_public_profiles: {
        Args: { user_ids?: string[] }
        Returns: {
          account_type: string
          area: string
          average_rating: number
          bio: string
          business_name: string
          business_verified: boolean
          celo_wallet_address: string
          completed_jobs_count: number
          connections_count: number
          country_code: string
          created_at: string
          expert_verified_at: string
          facebook_url: string
          full_name: string
          id: string
          intro_video_thumbnail: string
          intro_video_url: string
          is_boosted: boolean
          is_expert: boolean
          is_premium: boolean
          lga_name: string
          open_to_work: boolean
          profession: string
          profile_picture_url: string
          rating_count: number
          referral_code: string
          state_name: string
          updated_at: string
          user_id: string
          user_mode: string
          verification_status: string
          whatsapp_number: string
        }[]
      }
      get_safe_public_profile: {
        Args: { target_user_id: string }
        Returns: {
          area: string
          average_rating: number
          bio: string
          completed_jobs_count: number
          connections_count: number
          created_at: string
          expert_verified_at: string
          full_name: string
          is_boosted: boolean
          is_expert: boolean
          lga_name: string
          profession: string
          profile_picture_url: string
          rating_count: number
          state_name: string
          user_id: string
        }[]
      }
      get_safepay_payment_link: {
        Args: { p_short_code: string }
        Returns: Json
      }
      get_suspicious_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          full_name: string
          last_activity: string
          total_amount: number
          transaction_count: number
          user_id: string
        }[]
      }
      get_system_setting: { Args: { setting_key: string }; Returns: string }
      get_user_admin_role: { Args: Record<PropertyKey, never>; Returns: string }
      get_user_collaborations: {
        Args: { p_user_id: string }
        Returns: {
          last_completed_at: string
          partner_id: string
          project_count: number
          source: string
          total_amount: number
        }[]
      }
      get_verification_level: { Args: { p_user_id: string }; Returns: string }
      grant_admin_role:
        | { Args: { target_user_id: string }; Returns: boolean }
        | {
            Args: {
              target_role?: Database["public"]["Enums"]["user_role"]
              target_user_id: string
            }
            Returns: Json
          }
      has_admin_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      has_purchased_product: {
        Args: { p_product_id: string; p_user_id: string }
        Returns: boolean
      }
      has_user_role: {
        Args: {
          check_role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        Returns: boolean
      }
      increment_usage: {
        Args: { _key: string; _window_hours: number }
        Returns: number
      }
      increment_wallet_balance: {
        Args: { amount_to_add: number; target_user_id: string }
        Returns: undefined
      }
      initiate_developer_escrow_dispute: {
        Args: { p_developer_id: string; p_escrow_id: string; p_reason: string }
        Returns: Json
      }
      is_account_restricted: { Args: { p_user_id: string }; Returns: boolean }
      is_admin_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_course_enrolled: { Args: { p_course_id: string }; Returns: boolean }
      is_course_owner: { Args: { p_course_id: string }; Returns: boolean }
      is_digital_product_owner: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      is_enrolled_in_course: {
        Args: { p_course_id: string; p_user_id: string }
        Returns: boolean
      }
      is_group_lead_check: {
        Args: { p_group_id: string; p_user_id: string }
        Returns: boolean
      }
      is_group_member: {
        Args: { p_group_id: string; p_user_id: string }
        Returns: boolean
      }
      is_group_member_check: {
        Args: { p_group_id: string; p_user_id: string }
        Returns: boolean
      }
      is_institutional_partner_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_workroom_member: { Args: { p_workroom_id: string }; Returns: boolean }
      is_workroom_owner: { Args: { p_workroom_id: string }; Returns: boolean }
      join_class: { Args: { p_class_id: string }; Returns: Json }
      get_expert_class_recording_url: { Args: { p_class_id: string }; Returns: string | null }
      log_ip_activity: {
        Args: {
          p_action_type?: string
          p_ip_address: string
          p_user_agent?: string
          p_user_id?: string
        }
        Returns: string
      }
      lookup_user_by_email: { Args: { lookup_email: string }; Returns: Json }
      mark_safepay_complete: {
        Args: { p_safepay_id: string }
        Returns: undefined
      }
      moderate_course: {
        Args: { p_course_id: string; p_note?: string; p_status: string }
        Returns: undefined
      }
      pay_expert_verification_fee: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      pay_payment_request: {
        Args: {
          p_amount: number
          p_payer_id: string
          p_pin: string
          p_request_id: string
        }
        Returns: Json
      }
      place_gig_order: {
        Args: {
          p_amount: number
          p_delivery_days: number
          p_description: string
          p_gig_id: string
          p_milestones?: Json
          p_seller_id: string
          p_tier?: string
          p_title: string
        }
        Returns: Json
      }
      play_spin_wheel: { Args: Record<PropertyKey, never>; Returns: Json }
      process_ivorypay_deposit: {
        Args: {
          p_crypto_currency: string
          p_nc_amount: number
          p_reference: string
          p_settled_crypto: number
          p_user_id: string
          p_via: string
        }
        Returns: Json
      }
      process_mini_app_payment: {
        Args: {
          p_amount: number
          p_description: string
          p_mini_app_id: string
          p_tx_ref: string
          p_user_id: string
        }
        Returns: Json
      }
      process_mini_app_payout: {
        Args: {
          p_amount: number
          p_description: string
          p_mini_app_id: string
          p_tx_ref: string
          p_user_id: string
        }
        Returns: Json
      }
      propose_safepay: {
        Args: { p_amount: number; p_buyer_id: string; p_seller_id: string }
        Returns: Json
      }
      provision_celo_wallet: {
        Args: {
          p_encrypted_wallet: string
          p_user_id: string
          p_wallet_address: string
        }
        Returns: Json
      }
      purchase_digital_product: {
        Args: { p_product_id: string }
        Returns: Json
      }
      raise_safepay_dispute: {
        Args: { p_details?: string; p_reason: string; p_safepay_id: string }
        Returns: string
      }
      record_contract_safety_checkin: {
        Args: { p_checkin_type: string; p_contract_id: string }
        Returns: Json
      }
      record_physical_work_checkin: {
        Args: {
          p_next_checkin_at?: string
          p_session_id: string
          p_work_completed?: boolean
        }
        Returns: Json
      }
      refresh_admin_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refund_course_enrollment: {
        Args: { p_enrollment_id: string; p_reason?: string }
        Returns: Json
      }
      refund_developer_escrow: {
        Args: { p_developer_id: string; p_escrow_id: string; p_reason?: string }
        Returns: Json
      }
      refund_safepay: {
        Args: { p_escrow_id: string; p_requester: string }
        Returns: undefined
      }
      refund_withdrawable_balance: {
        Args: { p_reference: string }
        Returns: boolean
      }
      release_course_escrow: {
        Args: { p_enrollment_id?: string }
        Returns: number
      }
      release_developer_escrow: {
        Args: { p_developer_id: string; p_escrow_id: string }
        Returns: Json
      }
      release_gig_milestone: { Args: { p_milestone_id: string }; Returns: Json }
      release_safepay: {
        Args: { p_escrow_id: string; p_releaser: string }
        Returns: undefined
      }
      release_safepay_funds: {
        Args: { p_safepay_id: string }
        Returns: undefined
      }
      replace_mfa_recovery_codes: {
        Args: { p_code_hashes: string[] }
        Returns: number
      }
      request_fundraising_release: {
        Args: { p_fundraising_id: string; p_user_id: string }
        Returns: Json
      }
      reserve_withdrawable_balance: {
        Args: {
          p_amount: number
          p_pin: string
          p_reference: string
          p_user_id: string
        }
        Returns: string
      }
      resolve_user_id_by_email: { Args: { p_email: string }; Returns: string }
      respond_to_connection_request: {
        Args: { p_accept: boolean; p_request_id: string }
        Returns: Json
      }
      restore_mfa_recovery_code: {
        Args: { p_code_hash: string; p_user_id: string }
        Returns: undefined
      }
      revoke_admin_role: {
        Args: {
          target_role: Database["public"]["Enums"]["user_role"]
          target_user_id: string
        }
        Returns: Json
      }
      send_connection_request: {
        Args: { p_target_user_id: string }
        Returns: Json
      }
      set_physical_work_meeting_point: {
        Args: {
          p_lat?: number
          p_lng?: number
          p_meeting_point: string
          p_session_id: string
        }
        Returns: Json
      }
      settle_pretium_onramp_release_once: {
        Args: {
          p_receipt?: string
          p_reference: string
          p_transaction_code?: string
          p_webhook_payload?: Json
        }
        Returns: Json
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      sign_hire_contract: {
        Args: { p_contract_id: string; p_signature: string }
        Returns: Json
      }
      start_identity_submission: {
        Args: { p_doc_type: string }
        Returns: {
          challenge_code: string
          challenge_expires_at: string
          challenge_order: string[]
          id: string
        }[]
      }
      start_physical_work_safety: {
        Args: { p_source_id: string; p_source_type: string }
        Returns: Json
      }
      submit_identity_submission: {
        Args: {
          p_back: string
          p_frames: string[]
          p_front: string
          p_holding: string
          p_id: string
        }
        Returns: Json
      }
      submit_transaction_dispute: {
        Args: { p_details?: string; p_reason: string; p_transaction_id: string }
        Returns: string
      }
      subscribe_premium: {
        Args: { p_months?: number; p_user_id: string }
        Returns: Json
      }
      track_ad_click: { Args: { ad_id: string }; Returns: undefined }
      track_ad_impression: { Args: { ad_id: string }; Returns: undefined }
      transfer_funds: {
        Args: {
          amount: number
          pin_hash: string
          recipient_email: string
          sender_id: string
        }
        Returns: Json
      }
      transfer_funds_idempotent: {
        Args: {
          p_amount: number
          p_idempotency_key: string
          p_pin: string
          p_recipient_email: string
          p_sender_id: string
        }
        Returns: Json
      }
      transition_gig_order: {
        Args: { p_order_id: string; p_seller_notes?: string; p_status: string }
        Returns: Json
      }
      update_physical_work_location: {
        Args: {
          p_accuracy_m?: number
          p_captured_at?: string
          p_enabled: boolean
          p_lat?: number
          p_lng?: number
          p_session_id: string
        }
        Returns: Json
      }
      users_are_connected: {
        Args: { user1: string; user2: string }
        Returns: boolean
      }
      validate_developer_api_key: {
        Args: { p_key: string }
        Returns: {
          enabled: boolean
          mode: string
          user_id: string
        }[]
      }
      verify_internal_function_token: {
        Args: { p_token: string }
        Returns: boolean
      }
      verify_partner_portal: {
        Args: { p_pin: string; p_slug: string }
        Returns: Json
      }
    }
    Enums: {
      course_status: "draft" | "active" | "inactive"
      digital_product_category:
        | "document"
        | "ebook"
        | "pdf"
        | "template"
        | "audio"
        | "video"
        | "other"
      emergency_status: "pending" | "approved" | "rejected" | "disbursed"
      fundraising_status:
        | "pending"
        | "approved"
        | "rejected"
        | "completed"
        | "cancelled"
      group_category:
        | "technology"
        | "business"
        | "healthcare"
        | "education"
        | "agriculture"
        | "construction"
        | "finance"
        | "legal"
        | "creative"
        | "other"
      user_role: "user" | "admin" | "moderator" | "expert" | "super_admin"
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
      course_status: ["draft", "active", "inactive"],
      digital_product_category: [
        "document",
        "ebook",
        "pdf",
        "template",
        "audio",
        "video",
        "other",
      ],
      emergency_status: ["pending", "approved", "rejected", "disbursed"],
      fundraising_status: [
        "pending",
        "approved",
        "rejected",
        "completed",
        "cancelled",
      ],
      group_category: [
        "technology",
        "business",
        "healthcare",
        "education",
        "agriculture",
        "construction",
        "finance",
        "legal",
        "creative",
        "other",
      ],
      user_role: ["user", "admin", "moderator", "expert", "super_admin"],
    },
  },
} as const
