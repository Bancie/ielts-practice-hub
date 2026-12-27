import { Navigate, Route, Routes } from 'react-router'
import { RequireAuth } from './auth/RequireAuth.tsx'
import { DraftPreviewPage } from './pages/DraftPreviewPage.tsx'
import { HomePage } from './pages/HomePage.tsx'
import { ImportLibraryPage } from './pages/ImportLibraryPage.tsx'
import { ListeningExamPage } from './pages/ListeningExamPage.tsx'
import { ListeningListPage } from './pages/ListeningListPage.tsx'
import { LoginPage } from './pages/LoginPage.tsx'
import { ProgressPage } from './pages/ProgressPage.tsx'
import { ReadingExamPage } from './pages/ReadingExamPage.tsx'
import { ReadingListPage } from './pages/ReadingListPage.tsx'
import { ResultsListPage } from './pages/ResultsListPage.tsx'
import { ResultsPage } from './pages/ResultsPage.tsx'
import { SpeakingExamPage } from './pages/SpeakingExamPage.tsx'
import { SpeakingListPage } from './pages/SpeakingListPage.tsx'
import { WritingExamPage } from './pages/WritingExamPage.tsx'
import { WritingListPage } from './pages/WritingListPage.tsx'

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/library" element={<ImportLibraryPage />} />
        <Route path="/library/:testId/preview" element={<DraftPreviewPage />} />
        <Route path="/listening" element={<ListeningListPage />} />
        <Route path="/listening/attempts/:attemptId" element={<ListeningExamPage />} />
        <Route path="/reading" element={<ReadingListPage />} />
        <Route path="/reading/attempts/:attemptId" element={<ReadingExamPage />} />
        <Route path="/writing" element={<WritingListPage />} />
        <Route path="/writing/attempts/:attemptId" element={<WritingExamPage />} />
        <Route path="/speaking" element={<SpeakingListPage />} />
        <Route path="/speaking/attempts/:attemptId" element={<SpeakingExamPage />} />
        <Route path="/progress" element={<ProgressPage />} />
        <Route path="/results" element={<ResultsListPage />} />
        <Route path="/attempts/:attemptId/results" element={<ResultsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
