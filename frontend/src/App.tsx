import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";

import { AuthProvider } from "./auth/AuthProvider";
import { GuestOnly } from "./auth/GuestOnly";
import { RequireAuth } from "./auth/RequireAuth";
import { Layout } from "./components/Layout";
import { AnswersCheckPage } from "./pages/AnswersCheckPage";
import { AttemptPage } from "./pages/AttemptPage";
import { GradingPage } from "./pages/GradingPage";
import { LoginPage } from "./pages/LoginPage";
import { MaterialPage } from "./pages/MaterialPage";
import { MaterialsPage } from "./pages/MaterialsPage";
import { MyAssignmentsPage } from "./pages/MyAssignmentsPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ReviewPage } from "./pages/ReviewPage";
import { TestAssignmentsPage } from "./pages/TestAssignmentsPage";
import { TestDetailPage } from "./pages/TestDetailPage";
import { TestsPage } from "./pages/TestsPage";
import { queryClient } from "./queryClient";

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        }
      />
      <Route
        path="/register"
        element={
          <GuestOnly>
            <RegisterPage />
          </GuestOnly>
        }
      />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route path="/materials" element={<MaterialsPage />} />
        <Route path="/materials/:materialId" element={<MaterialPage />} />
        <Route path="/tests" element={<TestsPage />} />
        <Route path="/tests/:testId" element={<TestDetailPage />} />
        <Route path="/tests/:testId/assignments" element={<TestAssignmentsPage />} />
        <Route path="/assignments" element={<MyAssignmentsPage />} />
        <Route path="/grading" element={<GradingPage />} />
        <Route path="/results/:resultId" element={<AttemptPage />} />
        <Route path="/results/:resultId/review" element={<ReviewPage />} />
        <Route path="/answers/check" element={<AnswersCheckPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/materials" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
