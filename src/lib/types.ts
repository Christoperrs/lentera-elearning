export type UserRole = 'admin' | 'teacher' | 'student';
export type AvatarTone = 'teal' | 'amber' | 'rust' | 'blue';
export type ExamStatus = 'draft' | 'scheduled' | 'live' | 'closed';
export type QuestionType = 'mcq' | 'essay';
export type AttemptStatus = 'in_progress' | 'submitted' | 'graded';
export type ProctorStatus = 'ok' | 'flagged' | 'dismissed';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  nisn_nip?: string;
  bio: string;
  avatar_tone: AvatarTone;
  is_active?: number;
  token_version?: number;
}

export interface BentoLayoutItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SmartInsight {
  id: string;
  title: string;
  description: string;
  tone: 'amber' | 'rust' | 'teal' | 'blue';
  href: string;
  cta: string;
}

export interface AnnouncementItem {
  id: string;
  class_id: string | null;
  author_id: string;
  author_name: string;
  author_role: UserRole;
  title: string;
  body: string;
  is_pinned: number;
  created_at: string;
}

export interface TeacherDashboardData {
  role: 'teacher';
  user: SessionUser;
  activeTerm?: { id: string; name: string; semester: string } | null;
  schoolAnnouncements?: AnnouncementItem[];
  stats: {
    totalStudents: number;
    totalClasses: number;
    totalModules: number;
    averageScore: number;
    pendingEssays: number;
    examsThisMonth: number;
  };
  liveExam: {
    id: string;
    title: string;
    className: string;
    enrolledCount: number;
    writingCount: number;
    finishedCount: number;
    flaggedCount: number;
    remainingMinutes: number;
    totalMinutes: number;
    progressPercent: number;
    participants: Array<{ id: string; name: string; avatar_tone: AvatarTone; status: string }>;
  } | null;
  recentExams: Array<{
    id: string;
    title: string;
    className: string;
    studentCount: number;
    averageLabel: string;
    status: ExamStatus;
    scheduledAt: string | null;
    pendingCount: number;
  }>;
  insights: SmartInsight[];
  scoreDistribution: Array<{ label: string; count: number }>;
  topStudents: Array<{
    id: string;
    name: string;
    avatar_tone: AvatarTone;
    className: string;
    averageScore: number;
    attempts: number;
  }>;
  moduleProgress: Array<{
    classId: string;
    className: string;
    completedSlots: number;
    totalSlots: number;
    percent: number;
  }>;
  flaggedSnapshot: {
    attemptId: string;
    examId: string;
    studentName: string;
    avatar_tone: AvatarTone;
    eventCount: number;
    lastMessage: string;
  } | null;
  layout: BentoLayoutItem[] | null;
}

export interface StudentDashboardData {
  role: 'student';
  user: SessionUser;
  activeTerm?: { id: string; name: string; semester: string } | null;
  schoolAnnouncements?: AnnouncementItem[];
  stats: {
    enrolledClasses: number;
    completedModules: number;
    totalModules: number;
    averageScore: number;
    examsTaken: number;
    pendingAssignments?: number;
    openAttendance?: number;
  };
  liveExams: Array<{
    id: string;
    title: string;
    className: string;
    durationMinutes: number;
    remainingMinutes: number;
    attemptStatus: AttemptStatus | null;
    attemptId: string | null;
  }>;
  upcomingExams: Array<{
    id: string;
    title: string;
    className: string;
    durationMinutes: number;
    scheduledAt: string | null;
  }>;
  classes: Array<{
    id: string;
    name: string;
    subject: string;
    grade_level: string;
    join_code: string;
    accent_tone: AvatarTone;
    teacherName: string;
    completedModules: number;
    totalModules: number;
    percent: number;
  }>;
  recentResults: Array<{
    attemptId: string;
    examId: string;
    examTitle: string;
    className: string;
    status: AttemptStatus;
    totalScore: number;
    maxScore: number;
    percent: number;
    passingScore: number;
    submittedAt: string | null;
  }>;
}
