export interface SubjectRow {
  id: number;
  slug: string;
  name: string;
  description: string;
  display_order: number;
}

export interface UnitRow {
  id: number;
  subject_id: number;
  unit_number: number;
  slug: string;
  name: string;
  section: string;
  description: string;
}

export interface UnitWithCounts extends UnitRow {
  checked_notes_count: number;
  checked_flashcards_count: number;
  checked_questions_count: number;
  has_checked_content: boolean;
}

export interface TopicRow {
  id: number;
  unit_id: number;
  slug: string;
  name: string;
  display_order: number;
}

export interface NoteRow {
  id: number;
  topic_id: number;
  title: string;
  slug: string;
  content_md: string;
  diagram_url: string;
  diagram_caption: string;
  display_order: number;
  checked: boolean;
}

export interface FlashcardRow {
  id: number;
  topic_id: number;
  front: string;
  back: string;
  diagram_url: string;
  display_order: number;
  checked: boolean;
}

export interface PublicQuestion {
  id: number;
  external_id: string;
  topic_id: number;
  topic_name: string;
  year_shift: string;
  difficulty: string;
  q_type: 'mcq' | 'numerical';
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  diagram_url: string;
}

export interface GradedQuestion extends PublicQuestion {
  answer: string;
  solution: string;
  selected_answer: string;
  is_correct: boolean | null;
  marks_awarded: number;
  time_spent_sec: number;
}
