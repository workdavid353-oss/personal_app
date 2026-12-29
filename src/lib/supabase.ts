import { createClient } from '@supabase/supabase-js'

//const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY as string

export const supabase = createClient(supabaseUrl, supabaseKey)

export interface table_links_group {
  id: number
  created_at: string
  group_name: string
  category: string
  group_description: string
  user_id: number
}

export interface table_links {
  id: number
  created_at: string
  link: string
  group_link_id: number
  user_id: number
  link_name: string
}

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface TodoList {
  id: number
  created_at: string
  user_id: string
  name: string
  color: string
  sort_order: number
}

export interface Todo {
  id: number
  created_at: string
  updated_at: string
  title: string
  content: string | null
  completed: boolean
  priority: 'high' | 'medium' | 'low'
  due_date: string | null   // 'YYYY-MM-DD'
  due_time: string | null   // 'HH:MM[:SS]', when to send a reminder
  list_id: number | null
  subtasks: Subtask[]
  tags: string[] | null
  sort_order: number
  user_id: number | null
  recurrence_type: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'
  recurrence_weekdays: number[] | null
}

export interface UserStock {
  id: number
  created_at: string
  user_id: string
  symbol: string
  sort_order: number
}

export interface BankRate {
  id: number
  currency: string
  rate: number
  unit: number
  change: number
  fetched_at: string
}

export interface Note {
  id: number
  created_at: string
  updated_at: string
  title: string | null
  content: string
  color: string
  category_id: number | null
  sort_order: number
  user_id: number | null
  completed: boolean
}

export interface NoteCategory {
  id: number
  created_at: string
  name: string
  color: string
  sort_order: number
  user_id: number | null
}