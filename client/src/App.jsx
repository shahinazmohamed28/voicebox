import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import FeedbackForm from './pages/FeedbackForm';
import MyComplaints from './pages/MyComplaints';
import TrackComplaint from './pages/TrackComplaint';
import LecturerDashboard from './pages/LecturerDashboard';
import DeanDashboard from './pages/DeanDashboard';
import AdminPanel from './pages/AdminPanel';
import Anonymity from './pages/Anonymity';
import VerifyEmail from './pages/VerifyEmail';
import NotFound from './pages/NotFound';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/track" element={<TrackComplaint />} />
        <Route path="/how-anonymity-works" element={<Anonymity />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/feedback" element={<ProtectedRoute roles={['student']}><FeedbackForm /></ProtectedRoute>} />
        <Route path="/complaints" element={<ProtectedRoute roles={['student']}><MyComplaints /></ProtectedRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute roles={['lecturer', 'ta']}><LecturerDashboard /></ProtectedRoute>} />
        <Route path="/dean" element={<ProtectedRoute roles={['dean']}><DeanDashboard /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminPanel /></ProtectedRoute>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
