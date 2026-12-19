import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { RoleProtectedRoute } from "@/components/RoleProtectedRoute";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import RoleSelection from "./pages/RoleSelection";
import CompleteProfile from "./pages/CompleteProfile";
import Profile from "./pages/Profile";
import ApplicantDashboard from "./pages/ApplicantDashboard";
import InterviewerDashboard from "./pages/InterviewerDashboard";
import InterviewRoom from "./pages/InterviewRoom";
import Report from "./pages/Report";
import AIMockInterview from "./pages/AIMockInterview";
import JobBoard from "./pages/JobBoard";
import MyApplications from "./pages/MyApplications";
import PostJob from "./pages/PostJob";
import MyJobs from "./pages/MyJobs";
import JobApplicants from "./pages/JobApplicants";
import SmartJobMatch from "./pages/SmartJobMatch";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route
              path="/select-role"
              element={
                <ProtectedRoute>
                  <RoleSelection />
                </ProtectedRoute>
              }
            />
            <Route
              path="/complete-profile"
              element={
                <ProtectedRoute>
                  <CompleteProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/applicant"
              element={
                <RoleProtectedRoute requiredRole="applicant">
                  <ApplicantDashboard />
                </RoleProtectedRoute>
              }
            />
            <Route
              path="/interviewer"
              element={
                <RoleProtectedRoute requiredRole="interviewer">
                  <InterviewerDashboard />
                </RoleProtectedRoute>
              }
            />
            <Route
              path="/interview/:id"
              element={
                <ProtectedRoute>
                  <InterviewRoom />
                </ProtectedRoute>
              }
            />
            <Route
              path="/report/:id"
              element={
                <ProtectedRoute>
                  <Report />
                </ProtectedRoute>
              }
            />
            {/* AI Mock Interview (Applicant) */}
            <Route
              path="/mock-interview"
              element={
                <RoleProtectedRoute requiredRole="applicant">
                  <AIMockInterview />
                </RoleProtectedRoute>
              }
            />
            {/* Job Board & Applications (Applicant) */}
            <Route
              path="/jobs"
              element={
                <RoleProtectedRoute requiredRole="applicant">
                  <JobBoard />
                </RoleProtectedRoute>
              }
            />
            <Route
              path="/my-applications"
              element={
                <RoleProtectedRoute requiredRole="applicant">
                  <MyApplications />
                </RoleProtectedRoute>
              }
            />
            {/* Job Posting & Management (Interviewer) */}
            <Route
              path="/interviewer/post-job"
              element={
                <RoleProtectedRoute requiredRole="interviewer">
                  <PostJob />
                </RoleProtectedRoute>
              }
            />
            <Route
              path="/interviewer/jobs"
              element={
                <RoleProtectedRoute requiredRole="interviewer">
                  <MyJobs />
                </RoleProtectedRoute>
              }
            />
            <Route
              path="/interviewer/jobs/:jobId/applicants"
              element={
                <RoleProtectedRoute requiredRole="interviewer">
                  <JobApplicants />
                </RoleProtectedRoute>
              }
            />
            {/* Smart Job Match (Applicant) */}
            <Route
              path="/smart-match"
              element={
                <RoleProtectedRoute requiredRole="applicant">
                  <SmartJobMatch />
                </RoleProtectedRoute>
              }
            />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
