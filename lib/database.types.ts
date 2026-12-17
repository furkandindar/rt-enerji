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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      accounting_approval_cover_items: {
        Row: {
          accounting_request_id: string
          capacity_type: Database["public"]["Enums"]["accounting_capacity_type"]
          company_name: string
          created_at: string
          currency: Database["public"]["Enums"]["payment_currency"]
          id: string
          invoice_amount: number
          item_date: string
          item_subject: string
          payable_amount: number
          payee_name: string
          row_order: number
        }
        Insert: {
          accounting_request_id: string
          capacity_type: Database["public"]["Enums"]["accounting_capacity_type"]
          company_name: string
          created_at?: string
          currency?: Database["public"]["Enums"]["payment_currency"]
          id?: string
          invoice_amount: number
          item_date: string
          item_subject: string
          payable_amount: number
          payee_name: string
          row_order: number
        }
        Update: {
          accounting_request_id?: string
          capacity_type?: Database["public"]["Enums"]["accounting_capacity_type"]
          company_name?: string
          created_at?: string
          currency?: Database["public"]["Enums"]["payment_currency"]
          id?: string
          invoice_amount?: number
          item_date?: string
          item_subject?: string
          payable_amount?: number
          payee_name?: string
          row_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "accounting_approval_cover_items_accounting_request_id_fkey"
            columns: ["accounting_request_id"]
            isOneToOne: false
            referencedRelation: "accounting_approval_cover_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      accounting_approval_cover_requests: {
        Row: {
          created_at: string
          demirbas_registered: boolean
          document_no: string
          has_accounting_prog_entry: boolean
          has_arvento_record: boolean
          has_delivery_info: boolean
          has_dispatch_note: boolean
          has_invoice_record: boolean
          id: string
          paid_from_credit: boolean
          request_date: string
          request_id: string
          subject: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          demirbas_registered: boolean
          document_no: string
          has_accounting_prog_entry: boolean
          has_arvento_record: boolean
          has_delivery_info: boolean
          has_dispatch_note: boolean
          has_invoice_record: boolean
          id?: string
          paid_from_credit: boolean
          request_date?: string
          request_id: string
          subject: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          demirbas_registered?: boolean
          document_no?: string
          has_accounting_prog_entry?: boolean
          has_arvento_record?: boolean
          has_delivery_info?: boolean
          has_dispatch_note?: boolean
          has_invoice_record?: boolean
          id?: string
          paid_from_credit?: boolean
          request_date?: string
          request_id?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounting_approval_cover_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      app_roles: {
        Row: {
          code: string
          created_at: string
          description: string
          is_member: boolean
          label: string
          sort_order: number
          is_hidden: boolean
        }
        Insert: {
          code: string
          created_at?: string
          description: string
          is_member?: boolean
          label: string
          sort_order: number
          is_hidden?: boolean
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          is_member?: boolean
          label?: string
          sort_order?: number
          is_hidden?: boolean
        }
        Relationships: []
      }
      app_user_role_changes: {
        Row: {
          changed_at: string
          changed_by_email: string | null
          changed_by_user_id: string | null
          id: string
          new_role: string
          old_role: string | null
          reason: string | null
          user_email: string | null
          user_id: string
        }
        Insert: {
          changed_at?: string
          changed_by_email?: string | null
          changed_by_user_id?: string | null
          id?: string
          new_role: string
          old_role?: string | null
          reason?: string | null
          user_email?: string | null
          user_id: string
        }
        Update: {
          changed_at?: string
          changed_by_email?: string | null
          changed_by_user_id?: string | null
          id?: string
          new_role?: string
          old_role?: string | null
          reason?: string | null
          user_email?: string | null
          user_id?: string
        }
        Relationships: []
      }
      app_users: {
        Row: {
          created_at: string
          email: string
          employee_id: string | null
          id: string
          privacy_accepted_at: string | null
          role: string
        }
        Insert: {
          created_at?: string
          email: string
          employee_id?: string | null
          id: string
          privacy_accepted_at?: string | null
          role?: string
        }
        Update: {
          created_at?: string
          email?: string
          employee_id?: string | null
          id?: string
          privacy_accepted_at?: string | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_users_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_users_role_fkey"
            columns: ["role"]
            isOneToOne: false
            referencedRelation: "app_roles"
            referencedColumns: ["code"]
          },
        ]
      }
      approval_delegations: {
        Row: {
          cancelled_at: string | null
          cancelled_by_user_id: string | null
          created_at: string
          created_by_user_id: string
          delegate_employee_id: string
          delegator_employee_id: string
          ends_at: string
          group_id: string
          id: string
          leave_request_id: string | null
          reason: string | null
          source: string
          starts_at: string
          status: string
          workflow_definition_id: string
        }
        Insert: {
          cancelled_at?: string | null
          cancelled_by_user_id?: string | null
          created_at?: string
          created_by_user_id?: string
          delegate_employee_id: string
          delegator_employee_id: string
          ends_at: string
          group_id?: string
          id?: string
          leave_request_id?: string | null
          reason?: string | null
          source?: string
          starts_at: string
          status?: string
          workflow_definition_id: string
        }
        Update: {
          cancelled_at?: string | null
          cancelled_by_user_id?: string | null
          created_at?: string
          created_by_user_id?: string
          delegate_employee_id?: string
          delegator_employee_id?: string
          ends_at?: string
          group_id?: string
          id?: string
          leave_request_id?: string | null
          reason?: string | null
          source?: string
          starts_at?: string
          status?: string
          workflow_definition_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approval_delegations_cancelled_by_user_id_fkey"
            columns: ["cancelled_by_user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_delegations_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_delegations_delegate_employee_id_fkey"
            columns: ["delegate_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_delegations_delegator_employee_id_fkey"
            columns: ["delegator_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_delegations_leave_request_id_fkey"
            columns: ["leave_request_id"]
            isOneToOne: false
            referencedRelation: "leave_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_delegations_workflow_definition_id_fkey"
            columns: ["workflow_definition_id"]
            isOneToOne: false
            referencedRelation: "workflow_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      approval_letter_requests: {
        Row: {
          agreement_amount: string | null
          company: string
          comparison_approval_date: string | null
          content: string
          created_at: string | null
          has_contract: boolean | null
          has_payment_table: boolean | null
          id: string
          letter_date: string
          paid_amounts: Json | null
          project: string
          remaining_after_payment: string | null
          remaining_payment: string | null
          request_id: string
          requested_payment_amount: string | null
          subject: string
          updated_at: string | null
        }
        Insert: {
          agreement_amount?: string | null
          company: string
          comparison_approval_date?: string | null
          content: string
          created_at?: string | null
          has_contract?: boolean | null
          has_payment_table?: boolean | null
          id?: string
          letter_date: string
          paid_amounts?: Json | null
          project: string
          remaining_after_payment?: string | null
          remaining_payment?: string | null
          request_id: string
          requested_payment_amount?: string | null
          subject: string
          updated_at?: string | null
        }
        Update: {
          agreement_amount?: string | null
          company?: string
          comparison_approval_date?: string | null
          content?: string
          created_at?: string | null
          has_contract?: boolean | null
          has_payment_table?: boolean | null
          id?: string
          letter_date?: string
          paid_amounts?: Json | null
          project?: string
          remaining_after_payment?: string | null
          remaining_payment?: string | null
          request_id?: string
          requested_payment_amount?: string | null
          subject?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "approval_letter_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          code: string
          created_at: string
          display_order: number
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          code: string
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      contract_cover_requests: {
        Row: {
          advance_rate: string | null
          company_id: string
          contact_invoice_liaison: string | null
          contact_kep_email: string | null
          contact_legal_liaison: string | null
          contact_legal_name: string
          contact_project_info: string | null
          contact_project_liaison: string | null
          contact_tax_info: string | null
          contact_technical_liaison: string | null
          contract_amount: number | null
          contract_currency: Database["public"]["Enums"]["payment_currency"]
          contract_no: string | null
          contract_type: string
          contract_type_other: string | null
          counterparty_name: string
          created_at: string
          duration_text: string | null
          end_date: string | null
          guarantee_expiry_date: string | null
          guarantee_rate: string | null
          has_advance_payment: boolean
          has_guarantee_letter: boolean
          has_penalty: boolean
          has_precondition: boolean
          id: string
          is_template_contract: boolean
          notes: string | null
          payment_followup_person: string | null
          payment_method: string
          payment_schedule: Json
          penalty_rate: string | null
          precondition_detail: string | null
          pricing_type: string
          project_name: string
          request_id: string
          signing_date: string | null
          signed_cover_path: string | null
          stamp_duty_amount: number | null
          stamp_duty_company_share_pct: number
          stamp_duty_entered_at: string | null
          stamp_duty_entered_by_employee_id: string | null
          stamp_duty_note: string | null
          stamp_signed_at: string | null
          stamp_signed_by_employee_id: string | null
          stamped_documents: Json
          start_date: string | null
          subject: string
          updated_at: string
        }
        Insert: {
          advance_rate?: string | null
          company_id: string
          contact_invoice_liaison?: string | null
          contact_kep_email?: string | null
          contact_legal_liaison?: string | null
          contact_legal_name: string
          contact_project_info?: string | null
          contact_project_liaison?: string | null
          contact_tax_info?: string | null
          contact_technical_liaison?: string | null
          contract_amount?: number | null
          contract_currency?: Database["public"]["Enums"]["payment_currency"]
          contract_no?: string | null
          contract_type: string
          contract_type_other?: string | null
          counterparty_name: string
          created_at?: string
          duration_text?: string | null
          end_date?: string | null
          guarantee_expiry_date?: string | null
          guarantee_rate?: string | null
          has_advance_payment?: boolean
          has_guarantee_letter?: boolean
          has_penalty?: boolean
          has_precondition?: boolean
          id?: string
          is_template_contract?: boolean
          notes?: string | null
          payment_followup_person?: string | null
          payment_method: string
          payment_schedule?: Json
          penalty_rate?: string | null
          precondition_detail?: string | null
          pricing_type: string
          project_name: string
          request_id: string
          signing_date?: string | null
          signed_cover_path?: string | null
          stamp_duty_amount?: number | null
          stamp_duty_company_share_pct?: number
          stamp_duty_entered_at?: string | null
          stamp_duty_entered_by_employee_id?: string | null
          stamp_duty_note?: string | null
          stamp_signed_at?: string | null
          stamp_signed_by_employee_id?: string | null
          stamped_documents?: Json
          start_date?: string | null
          subject: string
          updated_at?: string
        }
        Update: {
          advance_rate?: string | null
          company_id?: string
          contact_invoice_liaison?: string | null
          contact_kep_email?: string | null
          contact_legal_liaison?: string | null
          contact_legal_name?: string
          contact_project_info?: string | null
          contact_project_liaison?: string | null
          contact_tax_info?: string | null
          contact_technical_liaison?: string | null
          contract_amount?: number | null
          contract_currency?: Database["public"]["Enums"]["payment_currency"]
          contract_no?: string | null
          contract_type?: string
          contract_type_other?: string | null
          counterparty_name?: string
          created_at?: string
          duration_text?: string | null
          end_date?: string | null
          guarantee_expiry_date?: string | null
          guarantee_rate?: string | null
          has_advance_payment?: boolean
          has_guarantee_letter?: boolean
          has_penalty?: boolean
          has_precondition?: boolean
          id?: string
          is_template_contract?: boolean
          notes?: string | null
          payment_followup_person?: string | null
          payment_method?: string
          payment_schedule?: Json
          penalty_rate?: string | null
          precondition_detail?: string | null
          pricing_type?: string
          project_name?: string
          request_id?: string
          signing_date?: string | null
          signed_cover_path?: string | null
          stamp_duty_amount?: number | null
          stamp_duty_company_share_pct?: number
          stamp_duty_entered_at?: string | null
          stamp_duty_entered_by_employee_id?: string | null
          stamp_duty_note?: string | null
          stamp_signed_at?: string | null
          stamp_signed_by_employee_id?: string | null
          stamped_documents?: Json
          start_date?: string | null
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_cover_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_cover_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_cover_requests_stamp_signed_by_employee_id_fkey"
            columns: ["stamp_signed_by_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_cover_requests_stamp_duty_entered_by_employee_id_fkey"
            columns: ["stamp_duty_entered_by_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_positions: {
        Row: {
          created_at: string
          employee_id: string
          end_date: string | null
          id: string
          is_primary: boolean
          position_id: string
          start_date: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          end_date?: string | null
          id?: string
          is_primary?: boolean
          position_id: string
          start_date: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          end_date?: string | null
          id?: string
          is_primary?: boolean
          position_id?: string
          start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_positions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_positions_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          created_at: string
          email: string | null
          employee_no: string | null
          first_name: string
          hire_date: string | null
          id: string
          last_name: string
          phone: string | null
          signature_font: string | null
          signature_path: string | null
          signature_text: string | null
          status: string
          termination_date: string | null
          updated_at: string | null
          is_system: boolean
        }
        Insert: {
          created_at?: string
          email?: string | null
          employee_no?: string | null
          first_name: string
          hire_date?: string | null
          id?: string
          last_name: string
          phone?: string | null
          signature_font?: string | null
          signature_path?: string | null
          signature_text?: string | null
          status?: string
          termination_date?: string | null
          updated_at?: string | null
          is_system?: boolean
        }
        Update: {
          created_at?: string
          email?: string | null
          employee_no?: string | null
          first_name?: string
          hire_date?: string | null
          id?: string
          last_name?: string
          phone?: string | null
          signature_font?: string | null
          signature_path?: string | null
          signature_text?: string | null
          status?: string
          termination_date?: string | null
          updated_at?: string | null
          is_system?: boolean
        }
        Relationships: []
      }
      expense_items: {
        Row: {
          amount: number
          created_at: string
          description: string
          document_no: string | null
          expense_request_id: string
          id: string
          item_date: string
          row_order: number
        }
        Insert: {
          amount: number
          created_at?: string
          description: string
          document_no?: string | null
          expense_request_id: string
          id?: string
          item_date: string
          row_order: number
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          document_no?: string | null
          expense_request_id?: string
          id?: string
          item_date?: string
          row_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "expense_items_expense_request_id_fkey"
            columns: ["expense_request_id"]
            isOneToOne: false
            referencedRelation: "expense_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_requests: {
        Row: {
          advance_amount: number | null
          created_at: string
          id: string
          is_travel: boolean
          project_code: string
          project_name: string
          request_date: string
          request_id: string
          travel_date: string | null
          travel_duration: string | null
          travel_person_count: number | null
          updated_at: string
          work_or_destination: string
        }
        Insert: {
          advance_amount?: number | null
          created_at?: string
          id?: string
          is_travel?: boolean
          project_code: string
          project_name: string
          request_date?: string
          request_id: string
          travel_date?: string | null
          travel_duration?: string | null
          travel_person_count?: number | null
          updated_at?: string
          work_or_destination: string
        }
        Update: {
          advance_amount?: number | null
          created_at?: string
          id?: string
          is_travel?: boolean
          project_code?: string
          project_name?: string
          request_date?: string
          request_id?: string
          travel_date?: string | null
          travel_duration?: string | null
          travel_person_count?: number | null
          updated_at?: string
          work_or_destination?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_approval_cover_items: {
        Row: {
          company_name: string
          created_at: string
          currency: Database["public"]["Enums"]["payment_currency"]
          expense_area: Database["public"]["Enums"]["finance_expense_area"] | null
          finance_request_id: string
          id: string
          invoice_amount: number
          item_date: string
          item_subject: string
          payable_amount: number
          payee_name: string
          row_order: number
        }
        Insert: {
          company_name: string
          created_at?: string
          currency?: Database["public"]["Enums"]["payment_currency"]
          expense_area?: Database["public"]["Enums"]["finance_expense_area"] | null
          finance_request_id: string
          id?: string
          invoice_amount: number
          item_date: string
          item_subject: string
          payable_amount: number
          payee_name: string
          row_order: number
        }
        Update: {
          company_name?: string
          created_at?: string
          currency?: Database["public"]["Enums"]["payment_currency"]
          expense_area?: Database["public"]["Enums"]["finance_expense_area"] | null
          finance_request_id?: string
          id?: string
          invoice_amount?: number
          item_date?: string
          item_subject?: string
          payable_amount?: number
          payee_name?: string
          row_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "finance_approval_cover_items_finance_request_id_fkey"
            columns: ["finance_request_id"]
            isOneToOne: false
            referencedRelation: "finance_approval_cover_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_approval_cover_requests: {
        Row: {
          account_available: boolean
          agreement_amount: string | null
          cash_flow_recorded: boolean
          comparison_approval_date: string | null
          created_at: string
          document_no: string
          expense_area: Database["public"]["Enums"]["finance_expense_area"]
          funding_source: Database["public"]["Enums"]["finance_funding_source"]
          has_contract: boolean | null
          has_payment_table: boolean | null
          has_rt_enerji_proforma: boolean
          id: string
          paid_amounts: Json | null
          remaining_after_payment: string | null
          remaining_payment: string | null
          request_date: string
          request_id: string
          requested_payment_amount: string | null
          subject: string
          updated_at: string
        }
        Insert: {
          account_available: boolean
          agreement_amount?: string | null
          cash_flow_recorded: boolean
          comparison_approval_date?: string | null
          created_at?: string
          document_no: string
          expense_area: Database["public"]["Enums"]["finance_expense_area"]
          funding_source: Database["public"]["Enums"]["finance_funding_source"]
          has_contract?: boolean | null
          has_payment_table?: boolean | null
          has_rt_enerji_proforma: boolean
          id?: string
          paid_amounts?: Json | null
          remaining_after_payment?: string | null
          remaining_payment?: string | null
          request_date?: string
          request_id: string
          requested_payment_amount?: string | null
          subject: string
          updated_at?: string
        }
        Update: {
          account_available?: boolean
          agreement_amount?: string | null
          cash_flow_recorded?: boolean
          comparison_approval_date?: string | null
          created_at?: string
          document_no?: string
          expense_area?: Database["public"]["Enums"]["finance_expense_area"]
          funding_source?: Database["public"]["Enums"]["finance_funding_source"]
          has_contract?: boolean | null
          has_payment_table?: boolean | null
          has_rt_enerji_proforma?: boolean
          id?: string
          paid_amounts?: Json | null
          remaining_after_payment?: string | null
          remaining_payment?: string | null
          request_date?: string
          request_id?: string
          requested_payment_amount?: string | null
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_approval_cover_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      grade_levels: {
        Row: {
          band: number
          created_at: string
          description: string | null
          display_order: number
          is_active: boolean
          name: string
        }
        Insert: {
          band: number
          created_at?: string
          description?: string | null
          display_order?: number
          is_active?: boolean
          name: string
        }
        Update: {
          band?: number
          created_at?: string
          description?: string | null
          display_order?: number
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      leave_request_compensations: {
        Row: {
          created_at: string
          entered_by_employee_id: string | null
          request_id: string
          updated_at: string
          wage_amount: number | null
        }
        Insert: {
          created_at?: string
          entered_by_employee_id?: string | null
          request_id: string
          updated_at?: string
          wage_amount?: number | null
        }
        Update: {
          created_at?: string
          entered_by_employee_id?: string | null
          request_id?: string
          updated_at?: string
          wage_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "leave_request_compensations_entered_by_employee_id_fkey"
            columns: ["entered_by_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_request_compensations_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_requests: {
        Row: {
          address_during_leave: string | null
          created_at: string
          end_datetime: string
          hr_note: string | null
          id: string
          leave_type: Database["public"]["Enums"]["leave_type"]
          overtime_amount: number | null
          reason: string | null
          remaining_days: number | null
          request_id: string
          start_datetime: string
          total_days: number | null
          updated_at: string | null
        }
        Insert: {
          address_during_leave?: string | null
          created_at?: string
          end_datetime: string
          hr_note?: string | null
          id?: string
          leave_type: Database["public"]["Enums"]["leave_type"]
          overtime_amount?: number | null
          reason?: string | null
          remaining_days?: number | null
          request_id: string
          start_datetime: string
          total_days?: number | null
          updated_at?: string | null
        }
        Update: {
          address_during_leave?: string | null
          created_at?: string
          end_datetime?: string
          hr_note?: string | null
          id?: string
          leave_type?: Database["public"]["Enums"]["leave_type"]
          overtime_amount?: number | null
          reason?: string | null
          remaining_days?: number | null
          request_id?: string
          start_datetime?: string
          total_days?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      mukayese_items: {
        Row: {
          created_at: string
          currency: Database["public"]["Enums"]["mukayese_currency"] | null
          description: string | null
          id: string
          kdv_rate: number | null
          mukayese_request_id: string
          quantity: number | null
          row_order: number
          row_type: Database["public"]["Enums"]["mukayese_row_type"]
          unit: Database["public"]["Enums"]["mukayese_unit"] | null
        }
        Insert: {
          created_at?: string
          currency?: Database["public"]["Enums"]["mukayese_currency"] | null
          description?: string | null
          id?: string
          kdv_rate?: number | null
          mukayese_request_id: string
          quantity?: number | null
          row_order: number
          row_type?: Database["public"]["Enums"]["mukayese_row_type"]
          unit?: Database["public"]["Enums"]["mukayese_unit"] | null
        }
        Update: {
          created_at?: string
          currency?: Database["public"]["Enums"]["mukayese_currency"] | null
          description?: string | null
          id?: string
          kdv_rate?: number | null
          mukayese_request_id?: string
          quantity?: number | null
          row_order?: number
          row_type?: Database["public"]["Enums"]["mukayese_row_type"]
          unit?: Database["public"]["Enums"]["mukayese_unit"] | null
        }
        Relationships: [
          {
            foreignKeyName: "mukayese_items_mukayese_request_id_fkey"
            columns: ["mukayese_request_id"]
            isOneToOne: false
            referencedRelation: "mukayese_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      mukayese_prices: {
        Row: {
          created_at: string
          id: string
          mukayese_item_id: string
          mukayese_supplier_id: string
          unit_price: number
        }
        Insert: {
          created_at?: string
          id?: string
          mukayese_item_id: string
          mukayese_supplier_id: string
          unit_price?: number
        }
        Update: {
          created_at?: string
          id?: string
          mukayese_item_id?: string
          mukayese_supplier_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "mukayese_prices_mukayese_item_id_fkey"
            columns: ["mukayese_item_id"]
            isOneToOne: false
            referencedRelation: "mukayese_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mukayese_prices_mukayese_supplier_id_fkey"
            columns: ["mukayese_supplier_id"]
            isOneToOne: false
            referencedRelation: "mukayese_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      mukayese_requests: {
        Row: {
          company: string
          created_at: string
          form_currency: Database["public"]["Enums"]["mukayese_currency"]
          form_date: string
          fx_eur_try: number | null
          fx_eur_usd: number | null
          fx_snapshot_at: string | null
          fx_usd_try: number | null
          id: string
          kdv_rate: number
          notes: string | null
          preparer_full_name: string
          project_title: string
          request_amount_text: string
          request_content: string
          request_id: string
          request_reason: string
          subject: string
          updated_at: string
        }
        Insert: {
          company: string
          created_at?: string
          form_currency: Database["public"]["Enums"]["mukayese_currency"]
          form_date?: string
          fx_eur_try?: number | null
          fx_eur_usd?: number | null
          fx_snapshot_at?: string | null
          fx_usd_try?: number | null
          id?: string
          kdv_rate?: number
          notes?: string | null
          preparer_full_name: string
          project_title: string
          request_amount_text: string
          request_content: string
          request_id: string
          request_reason: string
          subject: string
          updated_at?: string
        }
        Update: {
          company?: string
          created_at?: string
          form_currency?: Database["public"]["Enums"]["mukayese_currency"]
          form_date?: string
          fx_eur_try?: number | null
          fx_eur_usd?: number | null
          fx_snapshot_at?: string | null
          fx_usd_try?: number | null
          id?: string
          kdv_rate?: number
          notes?: string | null
          preparer_full_name?: string
          project_title?: string
          request_amount_text?: string
          request_content?: string
          request_id?: string
          request_reason?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mukayese_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      mukayese_suppliers: {
        Row: {
          column_order: number
          company_name: string
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          delivery_time: string | null
          id: string
          mukayese_request_id: string
          payment_terms: string | null
          technical_description: string | null
        }
        Insert: {
          column_order: number
          company_name: string
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          delivery_time?: string | null
          id?: string
          mukayese_request_id: string
          payment_terms?: string | null
          technical_description?: string | null
        }
        Update: {
          column_order?: number
          company_name?: string
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          delivery_time?: string | null
          id?: string
          mukayese_request_id?: string
          payment_terms?: string | null
          technical_description?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mukayese_suppliers_mukayese_request_id_fkey"
            columns: ["mukayese_request_id"]
            isOneToOne: false
            referencedRelation: "mukayese_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          message: string
          reference_id: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          reference_id?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          reference_id?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: []
      }
      onboarding_approval_requests: {
        Row: {
          approved_salary: number | null
          candidate_last_salary: number | null
          candidate_name: string
          candidate_title: string
          company_name: string
          created_at: string
          id: string
          info_note: string | null
          project_name: string
          proposed_net_salary: number | null
          replaced_employee_last_salary: number | null
          replaced_employee_name: string | null
          request_id: string
          request_reason: string
          salary_scale_range: string | null
          start_date: string
          updated_at: string
        }
        Insert: {
          approved_salary?: number | null
          candidate_last_salary?: number | null
          candidate_name: string
          candidate_title: string
          company_name: string
          created_at?: string
          id?: string
          info_note?: string | null
          project_name: string
          proposed_net_salary?: number | null
          replaced_employee_last_salary?: number | null
          replaced_employee_name?: string | null
          request_id: string
          request_reason: string
          salary_scale_range?: string | null
          start_date: string
          updated_at?: string
        }
        Update: {
          approved_salary?: number | null
          candidate_last_salary?: number | null
          candidate_name?: string
          candidate_title?: string
          company_name?: string
          created_at?: string
          id?: string
          info_note?: string | null
          project_name?: string
          proposed_net_salary?: number | null
          replaced_employee_last_salary?: number | null
          replaced_employee_name?: string | null
          request_id?: string
          request_reason?: string
          salary_scale_range?: string | null
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_approval_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_requests: {
        Row: {
          computer_setup_notes: string | null
          computer_setup_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          contact_info_notes: string | null
          contact_info_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          contract_signature_notes: string | null
          contract_signature_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          created_at: string | null
          department: string | null
          desk_cabinet_notes: string | null
          desk_cabinet_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          documents_upload_notes: string | null
          documents_upload_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          employee_name: string | null
          employee_title: string | null
          employment_period: string | null
          entry_registration_notes: string | null
          entry_registration_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          evaluation_calendar_notes: string | null
          evaluation_calendar_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          exit_reason_check_notes: string | null
          exit_reason_check_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          guidelines_delivery_notes: string | null
          guidelines_delivery_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          hiring_announcement_notes: string | null
          hiring_announcement_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          hospital_notification_notes: string | null
          hospital_notification_status: string | null
          hospital_rights_notification_notes: string | null
          hospital_rights_notification_status: string | null
          id: string
          job_description: string | null
          location: string | null
          mail_groups_notes: string | null
          mail_groups_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          mail_setup_notes: string | null
          mail_setup_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          org_chart_notes: string | null
          org_chart_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          pdks_card_notes: string | null
          pdks_card_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          phone_setup_notes: string | null
          phone_setup_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          qnap_o365_ip_notes: string | null
          qnap_o365_ip_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          reporting_manager: string | null
          request_id: string
          s4_guidelines_delivery_notes: string | null
          s4_guidelines_delivery_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          safety_instructions_notes: string | null
          safety_instructions_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          sgk_iskur_notification_notes: string | null
          sgk_iskur_notification_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          sgk_verification_notes: string | null
          sgk_verification_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          smoking_info_notes: string | null
          smoking_info_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          start_date: string | null
          stationery_request_notes: string | null
          stationery_request_status:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          updated_at: string | null
        }
        Insert: {
          computer_setup_notes?: string | null
          computer_setup_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          contact_info_notes?: string | null
          contact_info_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          contract_signature_notes?: string | null
          contract_signature_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          created_at?: string | null
          department?: string | null
          desk_cabinet_notes?: string | null
          desk_cabinet_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          documents_upload_notes?: string | null
          documents_upload_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          employee_name?: string | null
          employee_title?: string | null
          employment_period?: string | null
          entry_registration_notes?: string | null
          entry_registration_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          evaluation_calendar_notes?: string | null
          evaluation_calendar_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          exit_reason_check_notes?: string | null
          exit_reason_check_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          guidelines_delivery_notes?: string | null
          guidelines_delivery_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          hiring_announcement_notes?: string | null
          hiring_announcement_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          hospital_notification_notes?: string | null
          hospital_notification_status?: string | null
          hospital_rights_notification_notes?: string | null
          hospital_rights_notification_status?: string | null
          id?: string
          job_description?: string | null
          location?: string | null
          mail_groups_notes?: string | null
          mail_groups_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          mail_setup_notes?: string | null
          mail_setup_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          org_chart_notes?: string | null
          org_chart_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          pdks_card_notes?: string | null
          pdks_card_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          phone_setup_notes?: string | null
          phone_setup_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          qnap_o365_ip_notes?: string | null
          qnap_o365_ip_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          reporting_manager?: string | null
          request_id: string
          s4_guidelines_delivery_notes?: string | null
          s4_guidelines_delivery_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          safety_instructions_notes?: string | null
          safety_instructions_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          sgk_iskur_notification_notes?: string | null
          sgk_iskur_notification_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          sgk_verification_notes?: string | null
          sgk_verification_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          smoking_info_notes?: string | null
          smoking_info_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          start_date?: string | null
          stationery_request_notes?: string | null
          stationery_request_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          updated_at?: string | null
        }
        Update: {
          computer_setup_notes?: string | null
          computer_setup_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          contact_info_notes?: string | null
          contact_info_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          contract_signature_notes?: string | null
          contract_signature_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          created_at?: string | null
          department?: string | null
          desk_cabinet_notes?: string | null
          desk_cabinet_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          documents_upload_notes?: string | null
          documents_upload_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          employee_name?: string | null
          employee_title?: string | null
          employment_period?: string | null
          entry_registration_notes?: string | null
          entry_registration_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          evaluation_calendar_notes?: string | null
          evaluation_calendar_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          exit_reason_check_notes?: string | null
          exit_reason_check_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          guidelines_delivery_notes?: string | null
          guidelines_delivery_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          hiring_announcement_notes?: string | null
          hiring_announcement_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          hospital_notification_notes?: string | null
          hospital_notification_status?: string | null
          hospital_rights_notification_notes?: string | null
          hospital_rights_notification_status?: string | null
          id?: string
          job_description?: string | null
          location?: string | null
          mail_groups_notes?: string | null
          mail_groups_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          mail_setup_notes?: string | null
          mail_setup_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          org_chart_notes?: string | null
          org_chart_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          pdks_card_notes?: string | null
          pdks_card_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          phone_setup_notes?: string | null
          phone_setup_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          qnap_o365_ip_notes?: string | null
          qnap_o365_ip_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          reporting_manager?: string | null
          request_id?: string
          s4_guidelines_delivery_notes?: string | null
          s4_guidelines_delivery_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          safety_instructions_notes?: string | null
          safety_instructions_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          sgk_iskur_notification_notes?: string | null
          sgk_iskur_notification_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          sgk_verification_notes?: string | null
          sgk_verification_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          smoking_info_notes?: string | null
          smoking_info_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          start_date?: string | null
          stationery_request_notes?: string | null
          stationery_request_status?:
            | Database["public"]["Enums"]["checklist_status"]
            | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      organizational_units: {
        Row: {
          code: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          order_index: number
          parent_id: string | null
          unit_type_id: string
          updated_at: string | null
        }
        Insert: {
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          order_index?: number
          parent_id?: string | null
          unit_type_id: string
          updated_at?: string | null
        }
        Update: {
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          order_index?: number
          parent_id?: string | null
          unit_type_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organizational_units_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "organizational_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizational_units_unit_type_id_fkey"
            columns: ["unit_type_id"]
            isOneToOne: false
            referencedRelation: "unit_types"
            referencedColumns: ["id"]
          },
        ]
      }
      overtime_entries: {
        Row: {
          created_at: string | null
          full_name: string | null
          id: string
          overtime_hours: number
          overtime_pay: number
          overtime_request_id: string
          role_title: string
        }
        Insert: {
          created_at?: string | null
          full_name?: string | null
          id?: string
          overtime_hours: number
          overtime_pay: number
          overtime_request_id: string
          role_title: string
        }
        Update: {
          created_at?: string | null
          full_name?: string | null
          id?: string
          overtime_hours?: number
          overtime_pay?: number
          overtime_request_id?: string
          role_title?: string
        }
        Relationships: [
          {
            foreignKeyName: "overtime_entries_overtime_request_id_fkey"
            columns: ["overtime_request_id"]
            isOneToOne: false
            referencedRelation: "overtime_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      overtime_requests: {
        Row: {
          created_at: string | null
          hr_note: string | null
          id: string
          month: string
          next_shift: string | null
          next_shift_end: string | null
          next_shift_start: string | null
          overtime_type: Database["public"]["Enums"]["overtime_type"]
          previous_shift: string | null
          previous_shift_end: string | null
          previous_shift_start: string | null
          reason_category: Database["public"]["Enums"]["overtime_reason_category"]
          reason_detail: string
          request_id: string
          total_hours: number | null
          total_pay: number | null
          updated_at: string | null
          work_end_date: string | null
          work_location: string | null
          work_reason: string | null
          work_start_date: string | null
          year: number
        }
        Insert: {
          created_at?: string | null
          hr_note?: string | null
          id?: string
          month: string
          next_shift?: string | null
          next_shift_end?: string | null
          next_shift_start?: string | null
          overtime_type: Database["public"]["Enums"]["overtime_type"]
          previous_shift?: string | null
          previous_shift_end?: string | null
          previous_shift_start?: string | null
          reason_category: Database["public"]["Enums"]["overtime_reason_category"]
          reason_detail: string
          request_id: string
          total_hours?: number | null
          total_pay?: number | null
          updated_at?: string | null
          work_end_date?: string | null
          work_location?: string | null
          work_reason?: string | null
          work_start_date?: string | null
          year: number
        }
        Update: {
          created_at?: string | null
          hr_note?: string | null
          id?: string
          month?: string
          next_shift?: string | null
          next_shift_end?: string | null
          next_shift_start?: string | null
          overtime_type?: Database["public"]["Enums"]["overtime_type"]
          previous_shift?: string | null
          previous_shift_end?: string | null
          previous_shift_start?: string | null
          reason_category?: Database["public"]["Enums"]["overtime_reason_category"]
          reason_detail?: string
          request_id?: string
          total_hours?: number | null
          total_pay?: number | null
          updated_at?: string | null
          work_end_date?: string | null
          work_location?: string | null
          work_reason?: string | null
          work_start_date?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "overtime_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          category: string
          code: string
          description: string
          label: string
          sort_order: number
        }
        Insert: {
          category: string
          code: string
          description: string
          label: string
          sort_order: number
        }
        Update: {
          category?: string
          code?: string
          description?: string
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      position_types: {
        Row: {
          code: string
          color: string | null
          created_at: string
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          code: string
          color?: string | null
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          color?: string | null
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      positions: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          is_unit_head: boolean
          job_code: string
          level_band: number
          location: string | null
          order_index: number
          position_type_id: string | null
          reports_to_position_id: string | null
          title: string
          unit_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_unit_head?: boolean
          job_code: string
          level_band: number
          location?: string | null
          order_index?: number
          position_type_id?: string | null
          reports_to_position_id?: string | null
          title: string
          unit_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_unit_head?: boolean
          job_code?: string
          level_band?: number
          location?: string | null
          order_index?: number
          position_type_id?: string | null
          reports_to_position_id?: string | null
          title?: string
          unit_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "positions_level_band_fkey"
            columns: ["level_band"]
            isOneToOne: false
            referencedRelation: "grade_levels"
            referencedColumns: ["band"]
          },
          {
            foreignKeyName: "positions_position_type_id_fkey"
            columns: ["position_type_id"]
            isOneToOne: false
            referencedRelation: "position_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "positions_reports_to_position_id_fkey"
            columns: ["reports_to_position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "positions_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "organizational_units"
            referencedColumns: ["id"]
          },
        ]
      }
      request_approvals: {
        Row: {
          acted_by_employee_id: string | null
          approver_employee_id: string
          carried_over_from_id: string | null
          comment: string | null
          created_at: string
          decided_at: string | null
          id: string
          request_id: string
          revision_cycle: number
          revision_return_mode: string | null
          revision_target_approval_id: string | null
          sequence_order: number
          status: Database["public"]["Enums"]["approval_status"]
          workflow_step_id: string
        }
        Insert: {
          acted_by_employee_id?: string | null
          approver_employee_id: string
          carried_over_from_id?: string | null
          comment?: string | null
          created_at?: string
          decided_at?: string | null
          id?: string
          request_id: string
          revision_cycle?: number
          revision_return_mode?: string | null
          revision_target_approval_id?: string | null
          sequence_order: number
          status?: Database["public"]["Enums"]["approval_status"]
          workflow_step_id: string
        }
        Update: {
          acted_by_employee_id?: string | null
          approver_employee_id?: string
          carried_over_from_id?: string | null
          comment?: string | null
          created_at?: string
          decided_at?: string | null
          id?: string
          request_id?: string
          revision_cycle?: number
          revision_return_mode?: string | null
          revision_target_approval_id?: string | null
          sequence_order?: number
          status?: Database["public"]["Enums"]["approval_status"]
          workflow_step_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_approvals_acted_by_employee_id_fkey"
            columns: ["acted_by_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_approvals_carried_over_from_id_fkey"
            columns: ["carried_over_from_id"]
            isOneToOne: false
            referencedRelation: "request_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_approvals_approver_employee_id_fkey"
            columns: ["approver_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_approvals_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_approvals_revision_target_approval_id_fkey"
            columns: ["revision_target_approval_id"]
            isOneToOne: false
            referencedRelation: "request_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_approvals_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      request_attachments: {
        Row: {
          file_name: string
          file_path: string
          file_size: number
          id: string
          mime_type: string
          request_id: string
          step_attachment_config_id: string
          uploaded_at: string | null
          uploaded_by: string
        }
        Insert: {
          file_name: string
          file_path: string
          file_size: number
          id?: string
          mime_type: string
          request_id: string
          step_attachment_config_id: string
          uploaded_at?: string | null
          uploaded_by: string
        }
        Update: {
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          mime_type?: string
          request_id?: string
          step_attachment_config_id?: string
          uploaded_at?: string | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_attachments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_attachments_step_attachment_config_id_fkey"
            columns: ["step_attachment_config_id"]
            isOneToOne: false
            referencedRelation: "workflow_step_attachments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      request_extra_approvers: {
        Row: {
          added_by_employee_id: string
          added_in_cycle: number
          created_at: string
          employee_id: string
          id: string
          mode: string
          note: string | null
          request_id: string
          sort_order: number
          workflow_step_id: string
        }
        Insert: {
          added_by_employee_id: string
          added_in_cycle: number
          created_at?: string
          employee_id: string
          id?: string
          mode: string
          note?: string | null
          request_id: string
          sort_order: number
          workflow_step_id: string
        }
        Update: {
          added_by_employee_id?: string
          added_in_cycle?: number
          created_at?: string
          employee_id?: string
          id?: string
          mode?: string
          note?: string | null
          request_id?: string
          sort_order?: number
          workflow_step_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_extra_approvers_added_by_employee_id_fkey"
            columns: ["added_by_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_extra_approvers_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_extra_approvers_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_extra_approvers_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      request_form_requests: {
        Row: {
          amount: number | null
          company: string
          content: string
          created_at: string | null
          id: string
          quantity: string | null
          reason: string | null
          request_date: string
          request_id: string
          request_type: string
          requester_name: string
          subject: string
          updated_at: string | null
        }
        Insert: {
          amount?: number | null
          company: string
          content: string
          created_at?: string | null
          id?: string
          quantity?: string | null
          reason?: string | null
          request_date?: string
          request_id: string
          request_type: string
          requester_name: string
          subject: string
          updated_at?: string | null
        }
        Update: {
          amount?: number | null
          company?: string
          content?: string
          created_at?: string | null
          id?: string
          quantity?: string | null
          reason?: string | null
          request_date?: string
          request_id?: string
          request_type?: string
          requester_name?: string
          subject?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "request_form_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      request_mentions: {
        Row: {
          approval_id: string
          created_at: string
          id: string
          mentioned_by_employee_id: string
          mentioned_employee_id: string
          notified_at: string | null
          notified_via: string | null
          request_id: string
          source: string
        }
        Insert: {
          approval_id: string
          created_at?: string
          id?: string
          mentioned_by_employee_id: string
          mentioned_employee_id: string
          notified_at?: string | null
          notified_via?: string | null
          request_id: string
          source: string
        }
        Update: {
          approval_id?: string
          created_at?: string
          id?: string
          mentioned_by_employee_id?: string
          mentioned_employee_id?: string
          notified_at?: string | null
          notified_via?: string | null
          request_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_mentions_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: false
            referencedRelation: "request_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_mentions_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: false
            referencedRelation: "v_user_approval_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_mentions_mentioned_by_employee_id_fkey"
            columns: ["mentioned_by_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_mentions_mentioned_employee_id_fkey"
            columns: ["mentioned_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_mentions_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          completed_at: string | null
          created_at: string
          current_revision_cycle: number
          current_step: number
          id: string
          last_action: string | null
          last_action_at: string | null
          last_action_by: string | null
          parent_request_id: string | null
          pdf_path: string | null
          request_no: string
          requester_employee_id: string
          status: Database["public"]["Enums"]["request_status"]
          submitted_at: string | null
          updated_at: string | null
          workflow_definition_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          current_revision_cycle?: number
          current_step?: number
          id?: string
          last_action?: string | null
          last_action_at?: string | null
          last_action_by?: string | null
          parent_request_id?: string | null
          pdf_path?: string | null
          request_no: string
          requester_employee_id: string
          status?: Database["public"]["Enums"]["request_status"]
          submitted_at?: string | null
          updated_at?: string | null
          workflow_definition_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          current_revision_cycle?: number
          current_step?: number
          id?: string
          last_action?: string | null
          last_action_at?: string | null
          last_action_by?: string | null
          parent_request_id?: string | null
          pdf_path?: string | null
          request_no?: string
          requester_employee_id?: string
          status?: Database["public"]["Enums"]["request_status"]
          submitted_at?: string | null
          updated_at?: string | null
          workflow_definition_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "requests_last_action_by_fkey"
            columns: ["last_action_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_parent_request_id_fkey"
            columns: ["parent_request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_requester_employee_id_fkey"
            columns: ["requester_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_workflow_definition_id_fkey"
            columns: ["workflow_definition_id"]
            isOneToOne: false
            referencedRelation: "workflow_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission: string
          role: string
        }
        Insert: {
          permission: string
          role: string
        }
        Update: {
          permission?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_fkey"
            columns: ["permission"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "role_permissions_role_fkey"
            columns: ["role"]
            isOneToOne: false
            referencedRelation: "app_roles"
            referencedColumns: ["code"]
          },
        ]
      }
      salary_advance_requests: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          payment_method: string
          request_id: string
          salary_deduction_consent: boolean | null
          updated_at: string | null
        }
        Insert: {
          amount: number
          created_at?: string | null
          id?: string
          payment_method: string
          request_id: string
          salary_deduction_consent?: boolean | null
          updated_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          payment_method?: string
          request_id?: string
          salary_deduction_consent?: boolean | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "salary_advance_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      separation_approval_requests: {
        Row: {
          annual_leave_amount: number | null
          annual_leave_period: string | null
          company_name: string
          created_at: string
          deductions_amount: number | null
          deductions_period: string | null
          employee_name: string
          employee_title: string
          final_salary_amount: number | null
          final_salary_period: string | null
          hire_date: string
          id: string
          last_salary: number | null
          notice_amount: number | null
          notice_period: string | null
          overtime_amount: number | null
          overtime_period: string | null
          project_name: string
          request_id: string
          separation_date: string
          separation_reason: string
          severance_amount: number | null
          severance_period: string | null
          total_amount: number | null
          total_is_manual: boolean
          ugbt_amount: number | null
          ugbt_period: string | null
          updated_at: string
          weekend_work_amount: number | null
          weekend_work_period: string | null
        }
        Insert: {
          annual_leave_amount?: number | null
          annual_leave_period?: string | null
          company_name: string
          created_at?: string
          deductions_amount?: number | null
          deductions_period?: string | null
          employee_name: string
          employee_title: string
          final_salary_amount?: number | null
          final_salary_period?: string | null
          hire_date: string
          id?: string
          last_salary?: number | null
          notice_amount?: number | null
          notice_period?: string | null
          overtime_amount?: number | null
          overtime_period?: string | null
          project_name: string
          request_id: string
          separation_date: string
          separation_reason: string
          severance_amount?: number | null
          severance_period?: string | null
          total_amount?: number | null
          total_is_manual?: boolean
          ugbt_amount?: number | null
          ugbt_period?: string | null
          updated_at?: string
          weekend_work_amount?: number | null
          weekend_work_period?: string | null
        }
        Update: {
          annual_leave_amount?: number | null
          annual_leave_period?: string | null
          company_name?: string
          created_at?: string
          deductions_amount?: number | null
          deductions_period?: string | null
          employee_name?: string
          employee_title?: string
          final_salary_amount?: number | null
          final_salary_period?: string | null
          hire_date?: string
          id?: string
          last_salary?: number | null
          notice_amount?: number | null
          notice_period?: string | null
          overtime_amount?: number | null
          overtime_period?: string | null
          project_name?: string
          request_id?: string
          separation_date?: string
          separation_reason?: string
          severance_amount?: number | null
          severance_period?: string | null
          total_amount?: number | null
          total_is_manual?: boolean
          ugbt_amount?: number | null
          ugbt_period?: string | null
          updated_at?: string
          weekend_work_amount?: number | null
          weekend_work_period?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "separation_approval_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      separation_requests: {
        Row: {
          access_card_return_notes: string | null
          access_card_return_status: string | null
          accounting_advance_check_notes: string | null
          accounting_advance_check_status: string | null
          advance_check_notes: string | null
          advance_check_status: string | null
          annual_leave_amount: number | null
          annual_leave_days: number | null
          bank_institution_access_revocation_notes: string | null
          bank_institution_access_revocation_status: string | null
          created_at: string | null
          department: string | null
          documents_scan_notes: string | null
          documents_scan_status: string | null
          email_closure_notes: string | null
          email_closure_status: string | null
          employee_name: string | null
          employee_title: string | null
          employment_period: string | null
          equipment_return_notes: string | null
          equipment_return_status: string | null
          evaluation_calendar_removal_notes: string | null
          evaluation_calendar_removal_status: string | null
          exit_documents_notes: string | null
          exit_documents_status: string | null
          expense_form_review_notes: string | null
          expense_form_review_status: string | null
          expense_form_submission_notes: string | null
          expense_form_submission_status: string | null
          hospital_removal_notes: string | null
          hospital_removal_status: string | null
          id: string
          it_access_revocation_notes: string | null
          it_access_revocation_status: string | null
          job_description: string | null
          legal_equipment_return_notes: string | null
          legal_equipment_return_status: string | null
          location: string | null
          mersis_revocation_notes: string | null
          mersis_revocation_status: string | null
          notice_amount: number | null
          notice_weeks: number | null
          org_chart_removal_notes: string | null
          org_chart_removal_status: string | null
          payroll_processing_notes: string | null
          payroll_processing_status: string | null
          pc_check_notes: string | null
          pc_check_status: string | null
          personnel_list_removal_notes: string | null
          personnel_list_removal_status: string | null
          poa_uyap_revocation_notes: string | null
          poa_uyap_revocation_status: string | null
          qnap_o365_ip_removal_notes: string | null
          qnap_o365_ip_removal_status: string | null
          reporting_manager: string | null
          request_id: string
          security_notification_notes: string | null
          security_notification_status: string | null
          separation_date: string | null
          separation_reason: string | null
          severance_amount: number | null
          severance_days: number | null
          sgk_notification_notes: string | null
          sgk_notification_status: string | null
          uniform_return_notes: string | null
          uniform_return_status: string | null
          updated_at: string | null
        }
        Insert: {
          access_card_return_notes?: string | null
          access_card_return_status?: string | null
          accounting_advance_check_notes?: string | null
          accounting_advance_check_status?: string | null
          advance_check_notes?: string | null
          advance_check_status?: string | null
          annual_leave_amount?: number | null
          annual_leave_days?: number | null
          bank_institution_access_revocation_notes?: string | null
          bank_institution_access_revocation_status?: string | null
          created_at?: string | null
          department?: string | null
          documents_scan_notes?: string | null
          documents_scan_status?: string | null
          email_closure_notes?: string | null
          email_closure_status?: string | null
          employee_name?: string | null
          employee_title?: string | null
          employment_period?: string | null
          equipment_return_notes?: string | null
          equipment_return_status?: string | null
          evaluation_calendar_removal_notes?: string | null
          evaluation_calendar_removal_status?: string | null
          exit_documents_notes?: string | null
          exit_documents_status?: string | null
          expense_form_review_notes?: string | null
          expense_form_review_status?: string | null
          expense_form_submission_notes?: string | null
          expense_form_submission_status?: string | null
          hospital_removal_notes?: string | null
          hospital_removal_status?: string | null
          id?: string
          it_access_revocation_notes?: string | null
          it_access_revocation_status?: string | null
          job_description?: string | null
          legal_equipment_return_notes?: string | null
          legal_equipment_return_status?: string | null
          location?: string | null
          mersis_revocation_notes?: string | null
          mersis_revocation_status?: string | null
          notice_amount?: number | null
          notice_weeks?: number | null
          org_chart_removal_notes?: string | null
          org_chart_removal_status?: string | null
          payroll_processing_notes?: string | null
          payroll_processing_status?: string | null
          pc_check_notes?: string | null
          pc_check_status?: string | null
          personnel_list_removal_notes?: string | null
          personnel_list_removal_status?: string | null
          poa_uyap_revocation_notes?: string | null
          poa_uyap_revocation_status?: string | null
          qnap_o365_ip_removal_notes?: string | null
          qnap_o365_ip_removal_status?: string | null
          reporting_manager?: string | null
          request_id: string
          security_notification_notes?: string | null
          security_notification_status?: string | null
          separation_date?: string | null
          separation_reason?: string | null
          severance_amount?: number | null
          severance_days?: number | null
          sgk_notification_notes?: string | null
          sgk_notification_status?: string | null
          uniform_return_notes?: string | null
          uniform_return_status?: string | null
          updated_at?: string | null
        }
        Update: {
          access_card_return_notes?: string | null
          access_card_return_status?: string | null
          accounting_advance_check_notes?: string | null
          accounting_advance_check_status?: string | null
          advance_check_notes?: string | null
          advance_check_status?: string | null
          annual_leave_amount?: number | null
          annual_leave_days?: number | null
          bank_institution_access_revocation_notes?: string | null
          bank_institution_access_revocation_status?: string | null
          created_at?: string | null
          department?: string | null
          documents_scan_notes?: string | null
          documents_scan_status?: string | null
          email_closure_notes?: string | null
          email_closure_status?: string | null
          employee_name?: string | null
          employee_title?: string | null
          employment_period?: string | null
          equipment_return_notes?: string | null
          equipment_return_status?: string | null
          evaluation_calendar_removal_notes?: string | null
          evaluation_calendar_removal_status?: string | null
          exit_documents_notes?: string | null
          exit_documents_status?: string | null
          expense_form_review_notes?: string | null
          expense_form_review_status?: string | null
          expense_form_submission_notes?: string | null
          expense_form_submission_status?: string | null
          hospital_removal_notes?: string | null
          hospital_removal_status?: string | null
          id?: string
          it_access_revocation_notes?: string | null
          it_access_revocation_status?: string | null
          job_description?: string | null
          legal_equipment_return_notes?: string | null
          legal_equipment_return_status?: string | null
          location?: string | null
          mersis_revocation_notes?: string | null
          mersis_revocation_status?: string | null
          notice_amount?: number | null
          notice_weeks?: number | null
          org_chart_removal_notes?: string | null
          org_chart_removal_status?: string | null
          payroll_processing_notes?: string | null
          payroll_processing_status?: string | null
          pc_check_notes?: string | null
          pc_check_status?: string | null
          personnel_list_removal_notes?: string | null
          personnel_list_removal_status?: string | null
          poa_uyap_revocation_notes?: string | null
          poa_uyap_revocation_status?: string | null
          qnap_o365_ip_removal_notes?: string | null
          qnap_o365_ip_removal_status?: string | null
          reporting_manager?: string | null
          request_id?: string
          security_notification_notes?: string | null
          security_notification_status?: string | null
          separation_date?: string | null
          separation_reason?: string | null
          severance_amount?: number | null
          severance_days?: number | null
          sgk_notification_notes?: string | null
          sgk_notification_status?: string | null
          uniform_return_notes?: string | null
          uniform_return_status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "separation_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      stamp_requests: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          original_pdf_path: string
          request_id: string
          selected_pages: string
          stamp_id: string
          stamp_position: string
          stamp_position_overrides: Json | null
          stamp_x_ratio: number | null
          stamp_y_ratio: number | null
          stamped_pdf_path: string | null
          subject: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          original_pdf_path: string
          request_id: string
          selected_pages?: string
          stamp_id: string
          stamp_position?: string
          stamp_position_overrides?: Json | null
          stamp_x_ratio?: number | null
          stamp_y_ratio?: number | null
          stamped_pdf_path?: string | null
          subject?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          original_pdf_path?: string
          request_id?: string
          selected_pages?: string
          stamp_id?: string
          stamp_position?: string
          stamp_position_overrides?: Json | null
          stamp_x_ratio?: number | null
          stamp_y_ratio?: number | null
          stamped_pdf_path?: string | null
          subject?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stamp_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_requests_stamp_id_fkey"
            columns: ["stamp_id"]
            isOneToOne: false
            referencedRelation: "stamps"
            referencedColumns: ["id"]
          },
        ]
      }
      stamps: {
        Row: {
          company_id: string | null
          created_at: string | null
          height: number
          id: string
          image_path: string
          is_active: boolean
          name: string
          updated_at: string | null
          width: number
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          height?: number
          id?: string
          image_path: string
          is_active?: boolean
          name: string
          updated_at?: string | null
          width?: number
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          height?: number
          id?: string
          image_path?: string
          is_active?: boolean
          name?: string
          updated_at?: string | null
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "stamps_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      travel_assignment_requests: {
        Row: {
          accommodation_cost: number | null
          accommodation_needed: boolean
          actual_departure_at: string | null
          actual_return_at: string | null
          advance_requested: boolean
          assignment_subject: string
          assignment_summary: string | null
          company_id: string
          created_at: string | null
          destination_city: string
          destination_institution: string
          estimated_departure_at: string
          estimated_return_at: string
          id: string
          request_id: string
          transportation_cost: number | null
          transportation_type: string
          updated_at: string | null
        }
        Insert: {
          accommodation_cost?: number | null
          accommodation_needed?: boolean
          actual_departure_at?: string | null
          actual_return_at?: string | null
          advance_requested?: boolean
          assignment_subject: string
          assignment_summary?: string | null
          company_id: string
          created_at?: string | null
          destination_city: string
          destination_institution: string
          estimated_departure_at: string
          estimated_return_at: string
          id?: string
          request_id: string
          transportation_cost?: number | null
          transportation_type: string
          updated_at?: string | null
        }
        Update: {
          accommodation_cost?: number | null
          accommodation_needed?: boolean
          actual_departure_at?: string | null
          actual_return_at?: string | null
          advance_requested?: boolean
          assignment_subject?: string
          assignment_summary?: string | null
          company_id?: string
          created_at?: string | null
          destination_city?: string
          destination_institution?: string
          estimated_departure_at?: string
          estimated_return_at?: string
          id?: string
          request_id?: string
          transportation_cost?: number | null
          transportation_type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "travel_assignment_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_assignment_requests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_types: {
        Row: {
          code: string
          created_at: string
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      user_ms_tokens: {
        Row: {
          access_token: string
          access_token_expires_at: string
          created_at: string
          provider_user_id: string | null
          refresh_token: string
          scope: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token: string
          access_token_expires_at: string
          created_at?: string
          provider_user_id?: string | null
          refresh_token: string
          scope?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          access_token_expires_at?: string
          created_at?: string
          provider_user_id?: string | null
          refresh_token?: string
          scope?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workflow_content_viewers: {
        Row: {
          created_at: string
          id: string
          note: string | null
          position_id: string | null
          unit_id: string | null
          workflow_definition_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          position_id?: string | null
          unit_id?: string | null
          workflow_definition_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          position_id?: string | null
          unit_id?: string | null
          workflow_definition_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_content_viewers_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_content_viewers_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "organizational_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_content_viewers_workflow_definition_id_fkey"
            columns: ["workflow_definition_id"]
            isOneToOne: false
            referencedRelation: "workflow_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_definitions: {
        Row: {
          content_restricted: boolean
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_restricted: boolean | null
          name: string
          updated_at: string | null
          unit_manager_visible: boolean
        }
        Insert: {
          content_restricted?: boolean
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_restricted?: boolean | null
          name: string
          updated_at?: string | null
          unit_manager_visible?: boolean
        }
        Update: {
          content_restricted?: boolean
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_restricted?: boolean | null
          name?: string
          updated_at?: string | null
          unit_manager_visible?: boolean
        }
        Relationships: []
      }
      workflow_initiators: {
        Row: {
          created_at: string | null
          id: string
          position_id: string | null
          unit_id: string | null
          workflow_definition_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          position_id?: string | null
          unit_id?: string | null
          workflow_definition_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          position_id?: string | null
          unit_id?: string | null
          workflow_definition_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_initiators_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_initiators_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "organizational_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_initiators_workflow_definition_id_fkey"
            columns: ["workflow_definition_id"]
            isOneToOne: false
            referencedRelation: "workflow_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_step_attachments: {
        Row: {
          allowed_mime_types: string[] | null
          attachment_key: string | null
          created_at: string | null
          id: string
          is_required: boolean
          label: string
          max_file_size_bytes: number | null
          max_files: number | null
          workflow_step_id: string
        }
        Insert: {
          allowed_mime_types?: string[] | null
          attachment_key?: string | null
          created_at?: string | null
          id?: string
          is_required?: boolean
          label: string
          max_file_size_bytes?: number | null
          max_files?: number | null
          workflow_step_id: string
        }
        Update: {
          allowed_mime_types?: string[] | null
          attachment_key?: string | null
          created_at?: string | null
          id?: string
          is_required?: boolean
          label?: string
          max_file_size_bytes?: number | null
          max_files?: number | null
          workflow_step_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_step_attachments_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_steps: {
        Row: {
          action_type: string | null
          approver_type: Database["public"]["Enums"]["approver_type"]
          can_add_extra_approvers: boolean
          condition: Json | null
          created_at: string
          form_section_key: string | null
          id: string
          is_active: boolean
          is_required: boolean
          name: string
          phase: string
          static_position_id: string | null
          step_order: number
          workflow_definition_id: string
        }
        Insert: {
          action_type?: string | null
          approver_type: Database["public"]["Enums"]["approver_type"]
          can_add_extra_approvers?: boolean
          condition?: Json | null
          created_at?: string
          form_section_key?: string | null
          id?: string
          is_active?: boolean
          is_required?: boolean
          name: string
          phase?: string
          static_position_id?: string | null
          step_order: number
          workflow_definition_id: string
        }
        Update: {
          action_type?: string | null
          approver_type?: Database["public"]["Enums"]["approver_type"]
          can_add_extra_approvers?: boolean
          condition?: Json | null
          created_at?: string
          form_section_key?: string | null
          id?: string
          is_active?: boolean
          is_required?: boolean
          name?: string
          phase?: string
          static_position_id?: string | null
          step_order?: number
          workflow_definition_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_steps_static_position_id_fkey"
            columns: ["static_position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_steps_workflow_definition_id_fkey"
            columns: ["workflow_definition_id"]
            isOneToOne: false
            referencedRelation: "workflow_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_act_on_approval: { Args: { p_approval_id: string }; Returns: boolean }
      can_view_request_content: {
        Args: { p_request_id: string }
        Returns: boolean
      }
      can_view_sensitive_fields: {
        Args: { p_request_id: string }
        Returns: boolean
      }
      create_mukayese_request: {
        Args: {
          p_header: Json
          p_items: Json
          p_prices: Json
          p_requester_employee_id: string
          p_suppliers: Json
          p_workflow_definition_id: string
        }
        Returns: string
      }
      create_notification: {
        Args: {
          p_message: string
          p_reference_id?: string
          p_title: string
          p_type: string
          p_user_id: string
        }
        Returns: string
      }
      employees_who_can_view_request: {
        Args: { p_employee_ids?: string[]; p_request_id: string }
        Returns: {
          employee_id: string
        }[]
      }
      insert_extra_approvers_before: {
        Args: {
          p_added_by_employee_id: string
          p_before_approval_id: string
          p_dynamic_step_id: string
          p_employee_ids: string[]
          p_note?: string
        }
        Returns: number
      }
      my_access: { Args: never; Returns: Json }
      set_user_role: {
        Args: { p_reason?: string; p_role: string; p_user_id: string }
        Returns: undefined
      }
      unit_manager_requests: {
        Args: never
        Returns: Database["public"]["Tables"]["requests"]["Row"][]
      }
    }
    Enums: {
      accounting_capacity_type: "KAPASITE" | "ANASAHA" | "YEKA_1" | "YEKA_2"
      approval_status:
        | "PENDING"
        | "APPROVED"
        | "REJECTED"
        | "REVISION_REQUESTED"
      approver_type:
        | "REQUESTER"
        | "UNIT_HEAD"
        | "STATIC_POSITION"
        | "DYNAMIC_USER_LIST"
      checklist_status: "DONE" | "NOT_DONE" | "NA"
      finance_expense_area:
        | "ANA_SAHA"
        | "ELEKTRIKSEL_KAPASITE_ARTISI"
        | "YEKA_1"
        | "YEKA_2"
      finance_funding_source: "KREDI" | "OZ_KAYNAK" | "NAKIT_FAZLASI" | "DIGER"
      leave_type: "ANNUAL_LEAVE" | "SHORT_LEAVE" | "REMOTE_WORK"
      mukayese_currency: "TRY" | "USD" | "EUR"
      mukayese_row_type: "ITEM" | "SUBTOTAL"
      mukayese_unit: "ADET" | "SET" | "GUN"
      notification_type:
        | "APPROVAL_REQUIRED"
        | "REQUEST_APPROVED"
        | "REQUEST_REJECTED"
        | "REQUEST_CANCELLED"
        | "REQUEST_UPDATED"
        | "REVISION_REQUESTED"
        | "DELEGATION_ASSIGNED"
        | "DELEGATION_CANCELLED"
        | "MENTIONED"
        | "TASK_RETURN_REPORTED"
      overtime_reason_category:
        | "SHIFT_OUTSIDE"
        | "NON_CONTINUOUS"
        | "EMERGENCY_CASE"
        | "SUDDEN_DEVELOPMENT"
        | "ON_REQUEST"
        | "STAFF_SHORTAGE"
        | "REPORTING"
        | "ENERGY_PRODUCTION"
      overtime_type: "EMERGENCY" | "STAFF_SHORTAGE"
      payment_currency: "TRY" | "USD" | "EUR"
      request_status:
        | "DRAFT"
        | "PENDING"
        | "APPROVED"
        | "REJECTED"
        | "CANCELLED"
        | "AWAITING_COMPLETION"
        | "COMPLETED"
        | "REVISION_REQUESTED"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      accounting_capacity_type: ["KAPASITE", "ANASAHA", "YEKA_1", "YEKA_2"],
      approval_status: [
        "PENDING",
        "APPROVED",
        "REJECTED",
        "REVISION_REQUESTED",
      ],
      approver_type: [
        "REQUESTER",
        "UNIT_HEAD",
        "STATIC_POSITION",
        "DYNAMIC_USER_LIST",
      ],
      checklist_status: ["DONE", "NOT_DONE", "NA"],
      finance_expense_area: ["ANA_SAHA", "ELEKTRIKSEL_KAPASITE_ARTISI", "YEKA_1", "YEKA_2"],
      finance_funding_source: ["KREDI", "OZ_KAYNAK", "NAKIT_FAZLASI", "DIGER"],
      leave_type: ["ANNUAL_LEAVE", "SHORT_LEAVE", "REMOTE_WORK"],
      mukayese_currency: ["TRY", "USD", "EUR"],
      mukayese_row_type: ["ITEM", "SUBTOTAL"],
      mukayese_unit: ["ADET", "SET", "GUN"],
      notification_type: [
        "APPROVAL_REQUIRED",
        "REQUEST_APPROVED",
        "REQUEST_REJECTED",
        "REQUEST_CANCELLED",
        "REQUEST_UPDATED",
        "REVISION_REQUESTED",
        "DELEGATION_ASSIGNED",
        "DELEGATION_CANCELLED",
        "MENTIONED",
        "TASK_RETURN_REPORTED",
      ],
      overtime_reason_category: [
        "SHIFT_OUTSIDE",
        "NON_CONTINUOUS",
        "EMERGENCY_CASE",
        "SUDDEN_DEVELOPMENT",
        "ON_REQUEST",
        "STAFF_SHORTAGE",
        "REPORTING",
        "ENERGY_PRODUCTION",
      ],
      overtime_type: ["EMERGENCY", "STAFF_SHORTAGE"],
      payment_currency: ["TRY", "USD", "EUR"],
      request_status: [
        "DRAFT",
        "PENDING",
        "APPROVED",
        "REJECTED",
        "CANCELLED",
        "AWAITING_COMPLETION",
        "COMPLETED",
        "REVISION_REQUESTED",
      ],
    },
  },
} as const
