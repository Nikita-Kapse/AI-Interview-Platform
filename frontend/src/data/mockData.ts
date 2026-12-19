// Mock data for the Interview Platform

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: 'applicant' | 'interviewer';
}

export interface Interview {
  id: string;
  title: string;
  company: string;
  position: string;
  date: string;
  time: string;
  status: 'upcoming' | 'completed' | 'pending' | 'cancelled';
  interviewer?: string;
  applicant?: string;
  type: 'technical' | 'behavioral' | 'mock';
}

export interface Report {
  id: string;
  candidateName: string;
  position: string;
  date: string;
  score: number;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  keyPoints: string[];
}

export interface InterviewRequest {
  id: string;
  applicantName: string;
  position: string;
  requestedDate: string;
  message: string;
  status: 'pending' | 'accepted' | 'rejected';
}


