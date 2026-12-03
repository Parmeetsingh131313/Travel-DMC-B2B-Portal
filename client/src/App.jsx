import { Route, Routes } from 'react-router-dom';
import { RequireAdmin, RequireAgent } from './auth.jsx';
import Layout from './components/Layout.jsx';
import AdminApplication from './pages/AdminApplication.jsx';
import AdminAudit from './pages/AdminAudit.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import AgentDashboard from './pages/AgentDashboard.jsx';
import ApplicationStatus from './pages/ApplicationStatus.jsx';
import BookingDetail from './pages/BookingDetail.jsx';
import BookingForm from './pages/BookingForm.jsx';
import { ForgotPassword, ResetPassword } from './pages/PasswordReset.jsx';
import HotelDetail from './pages/HotelDetail.jsx';
import HotelSearch from './pages/HotelSearch.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import MyBookings from './pages/MyBookings.jsx';
import NotFound from './pages/NotFound.jsx';
import Register from './pages/Register.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        {/* Public */}
        <Route index element={<Landing />} />
        <Route path="register" element={<Register />} />
        <Route path="application" element={<ApplicationStatus />} />
        <Route path="login" element={<Login />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="admin/login" element={<Login admin />} />

        {/* Approved agents only */}
        <Route element={<RequireAgent />}>
          <Route path="dashboard" element={<AgentDashboard />} />
          <Route path="hotels" element={<HotelSearch />} />
          <Route path="hotels/:hotelId" element={<HotelDetail />} />
          <Route path="book/:roomTypeId" element={<BookingForm />} />
          <Route path="bookings" element={<MyBookings />} />
          <Route path="bookings/:bookingId" element={<BookingDetail />} />
        </Route>

        {/* QC staff only */}
        <Route element={<RequireAdmin />}>
          <Route path="admin" element={<AdminDashboard />} />
          <Route path="admin/applications/:id" element={<AdminApplication />} />
          <Route path="admin/audit" element={<AdminAudit />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
